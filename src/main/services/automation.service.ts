import { chromium, Browser, Page, BrowserContext, Locator } from 'playwright'
import path from 'path'
import fs from 'fs'
import log from 'electron-log'
import { PrismaClient } from '@prisma/client'
import { calculateFileHash, moveImageFile, waitForFileStable } from './image.service'

const prisma = new PrismaClient()

// Find a browser executable. Prefer installed Chrome so users do not need
// Playwright's bundled Chromium for the default workflow.
function findBrowserExecutable(): string | undefined {
  const possiblePaths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    // Standard ms-playwright location
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1228', 'chrome-win64', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1228', 'chrome-win', 'chrome.exe'),
  ]
  
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      log.info(`Found browser at: ${p}`)
      return p
    }
  }
  
  log.warn('Could not find Chrome/Chromium executable, using Playwright default')
  return undefined
}

export interface BrowserConfig {
  profilePath: string
  profileDirectory?: string
  cookieFilePath?: string
  headless?: boolean
  userDataDir?: string
}

export interface TaskConfig {
  taskId: string
  prompt: string
  conversationUrl?: string
  referenceImagePath?: string
  referenceImagePaths?: string[]
  outputCount: number
  customFolderPath?: string
}

export interface RunResult {
  success: boolean
  taskId: string
  assetsGenerated: number
  outputFolder: string
  error?: string
  errorCode?: AutomationErrorCode
  durationMs: number
}

export interface AutomationProgress {
  taskId?: string
  step: 'INIT' | 'OPEN_BROWSER' | 'NAVIGATE' | 'FILL_PROMPT' | 'UPLOAD_IMAGE' | 'GENERATE' | 'DOWNLOAD' | 'SAVE' | 'COMPLETE' | 'ERROR'
  message: string
  progress: number // 0-100
  assetsGenerated?: number
}

type ProgressCallback = (progress: AutomationProgress) => void
export type AutomationErrorCode =
  | 'UPLOAD_FAILED'
  | 'UPLOAD_TIMEOUT'
  | 'UPLOAD_NOT_CONFIRMED'
  | 'INPUT_FILE_MISSING'
  | 'EXECUTION_FAILED'
  | 'USER_STOPPED'

export class AutomationError extends Error {
  code: AutomationErrorCode

  constructor(code: AutomationErrorCode, message: string) {
    super(message)
    this.name = 'AutomationError'
    this.code = code
  }
}

const CHATGPT_URL = 'https://chatgpt.com/'
const CHATGPT_IMAGE_URL = 'https://chatgpt.com/?hpt=img'

export class ChatGPTAutomationService {
  private browser: Browser | null = null
  private context: BrowserContext | null = null
  private page: Page | null = null
  private config: BrowserConfig
  private isRunning = false
  private shouldStop = false
  private progressCallback: ProgressCallback | null = null

  constructor(config: BrowserConfig) {
    this.config = {
      headless: config.headless ?? false,
      ...config
    }
  }

  setProgressCallback(callback: ProgressCallback) {
    this.progressCallback = callback
  }

  private emitProgress(progress: AutomationProgress) {
    if (this.progressCallback && !this.shouldStop) {
      this.progressCallback(progress)
    }
  }

  async initialize(): Promise<void> {
    log.info('Initializing ChatGPT automation service...')
    log.info(`Cookie file: ${this.config.cookieFilePath || 'none'}`)
    log.info(`Profile path: ${this.config.profilePath || 'none'}`)
    
    try {
      // Find browser executable
      const browserPath = findBrowserExecutable()
      
      // Load cookies from file
      let storageState: { cookies: any[]; origins: any[] } | undefined
      if (this.config.cookieFilePath && fs.existsSync(this.config.cookieFilePath)) {
        log.info(`Loading cookies from: ${this.config.cookieFilePath}`)
        const cookies = await this.loadCookiesFromFile(this.config.cookieFilePath)
        if (cookies.length > 0) {
          storageState = { cookies, origins: [] }
          log.info(`Prepared ${cookies.length} cookies for login`)
        }
      }

      // Launch browser
      this.emitProgress({
        taskId: '',
        step: 'OPEN_BROWSER',
        message: 'Launching browser...',
        progress: 10
      })

      const browserArgs = [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-dev-shm-usage'
      ]

      if (this.config.profileDirectory) {
        browserArgs.push(`--profile-directory=${this.config.profileDirectory}`)
      }

      const persistentUserDataDir = this.config.userDataDir || this.config.profilePath

      if (persistentUserDataDir) {
        // Ensure user data directory exists
        if (!fs.existsSync(persistentUserDataDir)) {
          fs.mkdirSync(persistentUserDataDir, { recursive: true })
        }
        
        // Use persistent context with the requested Chrome user data dir/profile.
        this.context = await chromium.launchPersistentContext(persistentUserDataDir, {
          headless: this.config.headless,
          executablePath: browserPath,
          args: browserArgs
        })

        if (storageState?.cookies.length) {
          await this.context.addCookies(storageState.cookies)
        }
        
        // Export cookies to file for debugging
        if (this.context) {
          const allCookies = await this.context.cookies()
          const gptCookies = allCookies.filter(c => 
            c.domain.includes('chatgpt') || c.domain.includes('openai')
          )
          log.info(`Profile has ${gptCookies.length} ChatGPT cookies`)
          
          // Debug: log session token presence
          const hasSessionToken = gptCookies.some(c => c.name.includes('session') || c.name.includes('token'))
          log.info(`Has session/token cookie: ${hasSessionToken}`)
        }
      } else {
        // No profile - use cookie file for authentication
        this.browser = await chromium.launch({
          headless: this.config.headless,
          executablePath: browserPath,
          args: browserArgs
        })
        
        this.context = await this.browser.newContext({
          permissions: ['clipboard-read', 'clipboard-write'],
          storageState: storageState
        })
      }

      this.page = await this.context.newPage()
      
      log.info('Browser initialized successfully')
      this.emitProgress({
        taskId: '',
        step: 'INIT',
        message: 'Browser ready',
        progress: 20
      })
    } catch (error) {
      log.error('Failed to initialize browser:', error)
      const message = error instanceof Error ? error.message : String(error)
      if (message.includes('Opening in existing browser session')) {
        throw new Error(
          `Chrome profile ${this.config.profileDirectory || this.config.userDataDir || this.config.profilePath} is already open. Close all Chrome windows using that profile, then start Runner again. Playwright cannot control a Chrome profile that is already in use.`
        )
      }
      throw error
    }
  }

  private async loadCookiesFromFile(filePath: string): Promise<any[]> {
    try {
      const content = fs.readFileSync(filePath, 'utf-8')
      let cookies: any[] = []
      
      // Try to parse the file
      try {
        const parsed = JSON.parse(content)
        
        // Handle format: {"url": "...", "cookies": [...]} (Cookie-Editor format)
        if (parsed.cookies && Array.isArray(parsed.cookies)) {
          cookies = parsed.cookies
          log.info(`Loaded ${cookies.length} cookies from Cookie-Editor format`)
        }
        // Handle format: [...]
        else if (Array.isArray(parsed)) {
          cookies = parsed
          log.info(`Loaded ${cookies.length} cookies from array format`)
        }
        // Handle format: {"cookies": [...]}
        else if (parsed.cookies) {
          cookies = parsed.cookies
          log.info(`Loaded ${cookies.length} cookies from {cookies} format`)
        }
      } catch {
        // Try Netscape format
        const lines = content.split('\n')
        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed || trimmed.startsWith('#')) continue
          const parts = trimmed.split('\t')
          if (parts.length >= 7) {
            cookies.push({
              name: parts[5],
              value: parts[6],
              domain: parts[0],
              path: parts[2] || '/',
              expires: parts[1] !== '-1' ? parseInt(parts[1]) : -1,
              httpOnly: parts[3] === 'TRUE',
              secure: parts[4] === 'TRUE'
            })
          }
        }
        log.info(`Loaded ${cookies.length} cookies from Netscape format`)
      }
      
      // Normalize cookies for Playwright
      const normalizedCookies = cookies.map(c => ({
        name: c.name,
        value: c.value,
        domain: c.domain || '.chatgpt.com',
        path: c.path || '/',
        expires: c.expirationDate || c.expires || -1,
        httpOnly: c.httpOnly || false,
        secure: c.secure !== false,
        sameSite: c.sameSite || 'lax'
      }))
      
      // Filter for ChatGPT/OpenAI cookies
      const gptCookies = normalizedCookies.filter(c => 
        c.domain?.includes('chatgpt') || 
        c.domain?.includes('openai') || 
        c.domain?.includes('auth0') ||
        c.domain === '.chatgpt.com' || 
        c.domain === '.openai.com'
      )
      
      log.info(`Found ${gptCookies.length} relevant cookies for ChatGPT`)
      
      // Log user info if found
      const authInfoCookie = cookies.find(c => c.name === 'oai-client-auth-info')
      if (authInfoCookie) {
        try {
          const info = JSON.parse(decodeURIComponent(authInfoCookie.value))
          if (info.user) {
            log.info(`Cookie user: ${info.user.name} (${info.user.email})`)
          }
        } catch { /* ignore */ }
      }
      
      // Log session token presence
      const hasSessionToken = gptCookies.some(c => c.name.includes('session-token'))
      log.info(`Has session-token cookie: ${hasSessionToken}`)
      
      return gptCookies
    } catch (error) {
      log.error('Failed to load cookies from file:', error)
      return []
    }
  }

  async navigateToChatGPTHome(): Promise<boolean> {
    if (!this.page) {
      throw new Error('Browser not initialized')
    }

    this.emitProgress({
      taskId: '',
      step: 'NAVIGATE',
      message: 'Opening ChatGPT home...',
      progress: 25
    })

    try {
      await this.page.goto(CHATGPT_URL, {
        waitUntil: 'networkidle',
        timeout: 30000 
      })
      
      // Wait for page to be fully loaded
      await this.page.waitForLoadState('domcontentloaded')
      await this.page.waitForTimeout(2000)
      
      // Check if logged in
      const isLoggedIn = await this.checkLoginStatus()
      if (!isLoggedIn) {
        log.warn('Not logged in to ChatGPT, cookies may be invalid or expired')
        this.emitProgress({
          taskId: '',
          step: 'NAVIGATE',
          message: 'Not logged in - please check cookies',
          progress: 30
        })
      } else {
        log.info('Logged in to ChatGPT successfully')
      }
      
      log.info('Navigated to ChatGPT home successfully')
      this.emitProgress({
        taskId: '',
        step: 'NAVIGATE',
        message: isLoggedIn ? 'ChatGPT home loaded' : 'ChatGPT home loaded (not logged in)',
        progress: 30
      })

      return isLoggedIn
    } catch (error) {
      log.error('Failed to navigate to ChatGPT home:', error)
      throw error
    }
  }

  async navigateToChatSession(targetUrl: string = CHATGPT_IMAGE_URL): Promise<void> {
    if (!this.page) {
      throw new Error('Browser not initialized')
    }

    this.emitProgress({
      taskId: '',
      step: 'NAVIGATE',
      message: 'Opening task chat session...',
      progress: 32
    })

    try {
      log.info(`Opening task chat session URL: ${targetUrl}`)
      await this.page.goto(targetUrl, {
        waitUntil: 'networkidle',
        timeout: 30000
      })

      await this.page.waitForLoadState('domcontentloaded')
      await this.page.waitForTimeout(1500)

      log.info(`Navigated to ChatGPT session successfully: ${targetUrl}`)
      this.emitProgress({
        taskId: '',
        step: 'NAVIGATE',
        message: 'Task chat session loaded',
        progress: 35
      })
    } catch (error) {
      log.error('Failed to navigate to ChatGPT session:', error)
      throw error
    }
  }

  private async dismissDuplicateUploadDialog(): Promise<boolean> {
    if (!this.page) return false

    try {
      const duplicateDialog = this.page
        .locator('div[role="dialog"], [data-radix-dialog-content], .modal, [class*="modal"]')
        .filter({ hasText: /already uploaded this file/i })
        .first()

      if (!(await duplicateDialog.isVisible({ timeout: 1200 }).catch(() => false))) {
        return false
      }

      const okButton = duplicateDialog
        .locator('button, [role="button"]')
        .filter({ hasText: /^ok$/i })
        .first()

      if (await okButton.isVisible({ timeout: 1000 }).catch(() => false)) {
        await okButton.click()
      } else {
        await this.page.keyboard.press('Enter')
      }

      await this.page.waitForTimeout(500)
      log.info('Dismissed duplicate upload dialog')
      return true
    } catch (error) {
      log.warn('Could not dismiss duplicate upload dialog:', error instanceof Error ? error.message : String(error))
      return false
    }
  }

  private getSendButton(): Locator | null {
    if (!this.page) return null

    return this.page.locator([
      'button[aria-label*="Send"]',
      'button[aria-label*="Send message"]',
      'button[data-testid="send-button"]',
      'button[type="submit"]',
      '[data-testid="generate-button"]'
    ].join(', ')).last()
  }

  private async isSendButtonReady(): Promise<boolean> {
    const sendButton = this.getSendButton()
    if (!sendButton) return false

    try {
      if (!(await sendButton.isVisible({ timeout: 500 }).catch(() => false))) return false
      if (await sendButton.isDisabled({ timeout: 500 }).catch(() => true)) return false

      const ariaDisabled = await sendButton.getAttribute('aria-disabled').catch(() => null)
      const dataDisabled = await sendButton.getAttribute('data-disabled').catch(() => null)
      return ariaDisabled !== 'true' && dataDisabled !== 'true'
    } catch {
      return false
    }
  }

  private async waitForSendButtonReady(timeoutMs: number = 30000): Promise<boolean> {
    if (!this.page) return false

    const startTime = Date.now()
    while (Date.now() - startTime < timeoutMs && !this.shouldStop) {
      await this.dismissDuplicateUploadDialog()
      if (await this.isSendButtonReady()) {
        return true
      }
      await this.page.waitForTimeout(500)
    }

    return false
  }

  private async getGeneratedImageUrls(): Promise<string[]> {
    if (!this.page) return []

    const urls = await this.page.locator('img').evaluateAll((images) => {
      return images
        .map((image) => {
          const img = image as HTMLImageElement
          return img.currentSrc || img.src
        })
        .filter((src) => {
          if (!src || !src.startsWith('http')) return false
          return (
            src.includes('cdn.openai.com') ||
            src.includes('oaidalleapiprodscus.blob.core.windows.net') ||
            src.includes('files.oaiusercontent.com') ||
            src.includes('chatgpt.com/backend-api') ||
            src.includes('images.openai.com')
          )
        })
    }).catch(() => [])

    return Array.from(new Set(urls))
  }

  private async isGenerationInProgress(): Promise<boolean> {
    if (!this.page) return false

    const generatingIndicators = [
      '[aria-label*="Generating"]',
      '[aria-label*="Stop generating"]',
      'button[aria-label*="Stop"]',
      '[data-testid*="stop"]',
      '[class*="generating"]',
      '[class*="result-streaming"]'
    ]

    for (const selector of generatingIndicators) {
      const count = await this.page.locator(selector).count().catch(() => 0)
      if (count > 0) return true
    }

    return false
  }

  private async readPromptInputText(input: Locator): Promise<string> {
    return input.evaluate((element) => {
      if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
        return element.value
      }

      return (element.textContent || '').trim()
    }).catch(() => '')
  }

  private async fillPromptInput(input: Locator, prompt: string): Promise<void> {
    await input.click()
    await this.page!.keyboard.press('Control+A')
    await this.page!.keyboard.press('Backspace')

    try {
      await input.fill(prompt, { timeout: 5000 })
    } catch {
      await this.page!.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined)
      await this.page!.evaluate(async (text) => {
        await navigator.clipboard.writeText(text)
      }, prompt)
      await this.page!.keyboard.press('Control+V')
    }
  }

  private async waitForPromptFilled(input: Locator, prompt: string, timeoutMs: number = 10000): Promise<boolean> {
    const startTime = Date.now()
    const normalize = (value: string) => value
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
    const normalizedExpected = normalize(prompt)
    const expectedTokens = normalizedExpected
      .split(' ')
      .filter(token => token.length > 1)

    while (Date.now() - startTime < timeoutMs && !this.shouldStop) {
      const current = normalize(await this.readPromptInputText(input))
      const matchedTokens = expectedTokens.filter(token => current.includes(token)).length
      const tokenCoverage = expectedTokens.length ? matchedTokens / expectedTokens.length : 0
      const lengthCoverage = normalizedExpected.length ? current.length / normalizedExpected.length : 0

      if (
        current === normalizedExpected ||
        (tokenCoverage >= 0.85 && lengthCoverage >= 0.75) ||
        (normalizedExpected.length - current.length <= 3 && tokenCoverage >= 0.75)
      ) {
        return true
      }
      await this.page!.waitForTimeout(250)
    }

    return false
  }

  private async checkLoginStatus(): Promise<boolean> {
    if (!this.page) return false
    
    try {
      // Check for login indicators
      const loginButton = await this.page.locator('button:has-text("Log in"), button:has-text("Sign in")').count()
      const userAvatar = await this.page.locator('[data-testid="user-avatar"], img[alt*="Avatar"], [class*="avatar"]').count()
      const chatInput = await this.page.locator('textarea, div[contenteditable="true"]').count()
      
      const isLoggedIn = loginButton === 0 && (userAvatar > 0 || chatInput > 0)
      log.info(`Login status: ${isLoggedIn ? 'LOGGED IN' : 'NOT LOGGED IN'} (buttons: ${loginButton}, avatar: ${userAvatar}, input: ${chatInput})`)
      
      return isLoggedIn
    } catch (error) {
      log.warn('Failed to check login status:', error)
      return false
    }
  }

  async fillPrompt(prompt: string): Promise<void> {
    if (!this.page) {
      throw new Error('Browser not initialized')
    }

    this.emitProgress({
      taskId: '',
      step: 'FILL_PROMPT',
      message: 'Filling prompt...',
      progress: 35
    })

    try {
      // Try to find textarea with various selectors
      const selectors = [
        'textarea[placeholder*="message"]',
        'textarea[placeholder*="Message"]',
        'div[contenteditable="true"]',
        'textarea',
        '[data-testid="prompt-textarea"]'
      ]

      let textarea: Locator | null = null
      for (const selector of selectors) {
        try {
          textarea = this.page.locator(selector).first()
          await textarea.waitFor({ state: 'visible', timeout: 5000 })
          break
        } catch {
          continue
        }
      }

      if (!textarea) {
        throw new Error('Could not find prompt input field')
      }

      await this.fillPromptInput(textarea, prompt)
      const promptFilled = await this.waitForPromptFilled(textarea, prompt)
      if (!promptFilled) {
        const currentText = await this.readPromptInputText(textarea)
        log.warn(`Prompt verification was uncertain. Current length: ${currentText.length}, expected: ${prompt.length}. Continuing because composer has content.`)
        if (!currentText.trim()) {
          throw new Error('Prompt input is empty after fill')
        }
      }

      log.info('Prompt filled successfully')
      this.emitProgress({
        taskId: '',
        step: 'FILL_PROMPT',
        message: 'Prompt filled',
        progress: 40
      })
    } catch (error) {
      log.error('Failed to fill prompt:', error)
      throw error
    }
  }

  async uploadReferenceImage(imagePath: string): Promise<void> {
    if (!this.page) {
      throw new AutomationError('UPLOAD_FAILED', 'Browser page was not ready for image upload')
    }

    if (!fs.existsSync(imagePath)) {
      throw new AutomationError('INPUT_FILE_MISSING', `Input file is missing: ${imagePath}`)
    }

    this.emitProgress({
      taskId: '',
      step: 'UPLOAD_IMAGE',
      message: 'Uploading reference image...',
      progress: 45
    })

    try {
      // Ensure we can access clipboard
      await this.page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
      
      // Method 1: Direct file input (most reliable)
      log.info('Trying direct file input method...')
      
      // Find ALL file inputs on page
      const allFileInputs = await this.page.locator('input[type="file"]').all()
      log.info(`Found ${allFileInputs.length} file inputs on page`)
      
      if (allFileInputs.length > 0) {
        // Try the last one (usually the chat input)
        const fileInput = allFileInputs[allFileInputs.length - 1]
        await fileInput.setInputFiles(imagePath)
        log.info('Set file input with image')
        await this.page.waitForTimeout(1000)
        await this.dismissDuplicateUploadDialog()
      }
      
      // Method 2: Click attach button if exists
      log.info('Looking for attach button...')
      const attachSelectors = [
        'button[aria-label*="Add"]',
        'button[aria-label*="Image"]', 
        'button[aria-label*="Attach"]',
        'button[aria-label="Add files or images"]',
        '[data-testid="plus-button"]',
        'button[class*="attach"]',
        'button[class*="upload"]',
      ]
      
      for (const sel of attachSelectors) {
        const btns = await this.page.locator(sel).all()
        for (const btn of btns) {
          try {
            if (await btn.isVisible({ timeout: 500 }).catch(() => false)) {
              log.info(`Clicking: ${sel}`)
              await btn.click()
              await this.page.waitForTimeout(1000)
              
              // After click, try file input again
              const inputs = await this.page.locator('input[type="file"]').all()
              if (inputs.length > 0) {
                await inputs[inputs.length - 1].setInputFiles(imagePath)
                await this.page.waitForTimeout(1000)
                await this.dismissDuplicateUploadDialog()
                break
              }
            }
          } catch { continue }
        }
      }
      
      // Method 3: Drag and drop via CDP
      try {
        log.info('Trying drag-drop method...')
        const client = await this.page.context().newCDPSession(this.page)
        
        // Get element to drag to (the textarea)
        const target = await this.page.locator('[contenteditable="true"]').first()
        if (await target.isVisible({ timeout: 1000 }).catch(() => false)) {
          const box = await target.boundingBox()
          if (box) {
            await client.send('Input.dispatchDragEvent', {
              type: 'drop',
              x: box.x + box.width / 2,
              y: box.y + box.height / 2,
              data: { items: [], files: [imagePath], dragOperationsMask: 1 }
            })
          }
        }
      } catch (e) {
        log.warn('Drag-drop failed:', e instanceof Error ? e.message : String(e))
      }
      
      // Verify upload
      await this.dismissDuplicateUploadDialog()
      const readyAfterUpload = await this.waitForSendButtonReady(30000)
      const previewCount = await this.page.locator('img[src*="blob"]').count()
      const attachedCount = await this.page.locator('[class*="attached"], [class*="uploaded"], [data-testid*="image"]').count()
      
      const uploaded = readyAfterUpload || previewCount > 0 || attachedCount > 0
      log.info(`Image upload ${uploaded ? 'SUCCESS' : 'may have failed'} - previews: ${previewCount}, attached: ${attachedCount}`)

      if (!uploaded) {
        throw new AutomationError('UPLOAD_NOT_CONFIRMED', 'Reference image upload was not confirmed by the ChatGPT UI')
      }

      this.emitProgress({
        taskId: '',
        step: 'UPLOAD_IMAGE',
        message: readyAfterUpload ? 'Reference image uploaded and send is ready' : uploaded ? 'Reference image uploaded' : 'Upload may need verification',
        progress: 50
      })
    } catch (error) {
      if (error instanceof AutomationError) {
        throw error
      }

      const message = error instanceof Error ? error.message : String(error)
      if (/timeout/i.test(message)) {
        throw new AutomationError('UPLOAD_TIMEOUT', message)
      }

      throw new AutomationError('UPLOAD_FAILED', message)
    }
  }

  async submitGeneration(): Promise<void> {
    if (!this.page) {
      throw new Error('Browser not initialized')
    }

    this.emitProgress({
      taskId: '',
      step: 'GENERATE',
      message: 'Submitting generation request...',
      progress: 55
    })

    try {
      const sendReady = await this.waitForSendButtonReady(30000)
      if (!sendReady) {
        throw new Error('Send button was not ready after prompt fill')
      }

      const submitButton = this.getSendButton()

      if (submitButton && await this.isSendButtonReady()) {
        await submitButton.click()
      } else {
        throw new Error('Could not find a ready Send button')
      }

      log.info('Generation request submitted')
      this.emitProgress({
        taskId: '',
        step: 'GENERATE',
        message: 'Waiting for generation...',
        progress: 60
      })
    } catch (error) {
      log.error('Failed to submit generation:', error)
      throw error
    }
  }

  async waitForGeneration(timeoutMinutes: number = 5): Promise<string[]> {
    if (!this.page) {
      throw new Error('Browser not initialized')
    }

    const startTime = Date.now()
    const timeoutMs = timeoutMinutes * 60 * 1000
    const imageUrls: string[] = []

    this.emitProgress({
      taskId: '',
      step: 'GENERATE',
      message: 'Monitoring generation progress...',
      progress: 65
    })

    try {
      // Wait for images to appear
      const imageSelectors = [
        'img[src*="cdn.openai"]',
        'img[src*="梅西"]',
        'img[loading="lazy"]',
        'img[alt*="Generated"]',
        '[data-testid="image-result"] img',
        'img'
      ]

      while (Date.now() - startTime < timeoutMs && !this.shouldStop) {
        for (const selector of imageSelectors) {
          try {
            const images = await this.page.locator(selector).all()
            for (const img of images) {
              const src = await img.getAttribute('src')
              if (src && src.startsWith('http') && !imageUrls.includes(src)) {
                imageUrls.push(src)
                log.info(`Found image: ${src.substring(0, 100)}...`)
                
                const progress = Math.min(65 + (imageUrls.length * 10), 85)
                this.emitProgress({
                  taskId: '',
                  step: 'GENERATE',
                  message: `Found ${imageUrls.length} image(s)...`,
                  progress
                })
              }
            }
          } catch {
            continue
          }
        }

        // Check for generation complete indicators
        const isGenerating = await this.page.locator('[aria-label*="Generating"], [class*="generating"], [class*="loading"]').count()
        if (isGenerating === 0 && imageUrls.length > 0) {
          break
        }

        await this.page.waitForTimeout(2000)
      }

      log.info(`Generation complete. Found ${imageUrls.length} images`)
      this.emitProgress({
        taskId: '',
        step: 'GENERATE',
        message: `Found ${imageUrls.length} generated images`,
        progress: 85
      })

      return imageUrls
    } catch (error) {
      log.error('Failed during generation wait:', error)
      throw error
    }
  }

  async waitForNewGeneration(previousImageUrls: string[] = [], expectedCount: number = 1, timeoutMinutes: number = 5): Promise<string[]> {
    if (!this.page) {
      throw new Error('Browser not initialized')
    }

    const startTime = Date.now()
    const timeoutMs = timeoutMinutes * 60 * 1000
    const previousUrlSet = new Set(previousImageUrls)
    let imageUrls: string[] = []
    let stableSince: number | null = null
    let lastSignature = ''
    let lastProgressMessage = ''
    let lastProgressAt = 0

    this.emitProgress({
      taskId: '',
      step: 'GENERATE',
      message: 'Monitoring generation progress...',
      progress: 65
    })

    try {
      while (Date.now() - startTime < timeoutMs && !this.shouldStop) {
        const currentUrls = await this.getGeneratedImageUrls()
        imageUrls = currentUrls.filter(url => !previousUrlSet.has(url))

        if (imageUrls.length > 0) {
          const progress = Math.min(65 + (imageUrls.length * 10), 85)
          const message = `Found ${imageUrls.length} new generated image(s)...`
          if (message !== lastProgressMessage || Date.now() - lastProgressAt > 10000) {
            this.emitProgress({
              taskId: '',
              step: 'GENERATE',
              message,
              progress
            })
            lastProgressMessage = message
            lastProgressAt = Date.now()
          }
        }

        const signature = imageUrls.slice().sort().join('|')
        if (signature && signature === lastSignature) {
          stableSince = stableSince ?? Date.now()
        } else {
          stableSince = null
          lastSignature = signature
        }

        const isGenerating = await this.isGenerationInProgress()
        const hasEnoughImages = imageUrls.length >= Math.max(1, expectedCount)
        const imageListStable = stableSince !== null && Date.now() - stableSince >= 5000
        const imageListLongStable = stableSince !== null && Date.now() - stableSince >= 20000

        if (imageUrls.length > 0 && ((!isGenerating && (hasEnoughImages || imageListStable)) || imageListLongStable)) {
          if (imageListLongStable && isGenerating) {
            log.warn('Generation indicators still visible, but generated image URLs were stable for 20s. Continuing to download.')
          }
          break
        }

        await this.page.waitForTimeout(2000)
      }

      log.info(`Generation complete. Found ${imageUrls.length} new images`)
      this.emitProgress({
        taskId: '',
        step: 'GENERATE',
        message: `Found ${imageUrls.length} new generated images`,
        progress: 85
      })

      return imageUrls
    } catch (error) {
      log.error('Failed during generation wait:', error)
      throw error
    }
  }

  async downloadImages(urls: string[], outputFolder: string, tempDownloadPath: string): Promise<string[]> {
    if (!this.page) {
      throw new Error('Browser not initialized')
    }

    this.emitProgress({
      taskId: '',
      step: 'DOWNLOAD',
      message: 'Downloading images...',
      progress: 90
    })

    const downloadedPaths: string[] = []

    try {
      if (!fs.existsSync(tempDownloadPath)) {
        fs.mkdirSync(tempDownloadPath, { recursive: true })
      }

      for (let i = 0; i < urls.length; i++) {
        const url = urls[i]
        try {
          const response = await this.page.context().request.get(url, { timeout: 60000 })
          if (!response.ok()) {
            throw new Error(`HTTP ${response.status()}`)
          }

          const contentType = response.headers()['content-type'] || ''
          const ext = contentType.includes('png') ? '.png'
            : contentType.includes('webp') ? '.webp'
              : contentType.includes('gif') ? '.gif'
                : '.jpg'
          const sourcePath = path.join(tempDownloadPath, `generated-${Date.now()}-${i}${ext}`)
          fs.writeFileSync(sourcePath, await response.body())

          if (await waitForFileStable(sourcePath)) {
            const { path: destPath } = await moveImageFile(sourcePath, outputFolder)
            downloadedPaths.push(destPath)
          }
        } catch (error) {
          log.warn(`Failed to download image ${url}:`, error)
        }
      }

      log.info(`Downloaded ${downloadedPaths.length} images`)
      this.emitProgress({
        taskId: '',
        step: 'DOWNLOAD',
        message: `Downloaded ${downloadedPaths.length} images`,
        progress: 95
      })

      return downloadedPaths
    } catch (error) {
      log.error('Failed to download images:', error)
      throw error
    }
  }

  async saveToDatabase(taskId: string, imagePaths: string[]): Promise<number> {
    this.emitProgress({
      taskId,
      step: 'SAVE',
      message: 'Saving to database...',
      progress: 98
    })

    try {
      let savedCount = 0
      
      for (const imagePath of imagePaths) {
        if (!fs.existsSync(imagePath)) continue

        const hash = calculateFileHash(imagePath)
        const stats = fs.statSync(imagePath)
        const filename = path.basename(imagePath)

        // Check for duplicate
        const existing = await prisma.asset.findUnique({ where: { hash } })
        if (existing) {
          log.info(`Skipping duplicate image: ${hash}`)
          continue
        }

        await prisma.asset.create({
          data: {
            taskId,
            filename,
            path: imagePath,
            hash,
            size: stats.size,
            status: 'COMPLETED'
          }
        })
        savedCount++
      }

      log.info(`Saved ${savedCount} assets to database`)
      return savedCount
    } catch (error) {
      log.error('Failed to save to database:', error)
      throw error
    }
  }

  async runTask(taskConfig: TaskConfig, outputPath: string, tempDownloadPath: string): Promise<RunResult> {
    const startTime = Date.now()
    this.isRunning = true
    this.shouldStop = false

    this.emitProgress({
      taskId: taskConfig.taskId,
      step: 'INIT',
      message: 'Starting task...',
      progress: 5
    })

    try {
      // Ensure output directory exists
      let taskOutputPath = outputPath
      if (taskConfig.customFolderPath) {
        taskOutputPath = taskConfig.customFolderPath
      }
      if (!fs.existsSync(taskOutputPath)) {
        fs.mkdirSync(taskOutputPath, { recursive: true })
      }

      // Initialize browser if not already done
      if (!this.page) {
        await this.initialize()
      }

      if (!taskConfig.conversationUrl) {
        log.warn(`Task ${taskConfig.taskId} has no saved chat session URL; falling back to ${CHATGPT_IMAGE_URL}`)
      }

      const targetChatUrl = taskConfig.conversationUrl || CHATGPT_IMAGE_URL
      log.info(`Task ${taskConfig.taskId} target chat URL: ${targetChatUrl}`)

      // Open the task's saved chat session URL before upload/fill.
      await this.navigateToChatSession(targetChatUrl)

      // Upload reference images FIRST if provided (single or multiple)
      const imagePaths = taskConfig.referenceImagePaths || 
        (taskConfig.referenceImagePath ? [taskConfig.referenceImagePath] : [])
      
      for (const imagePath of imagePaths) {
        await this.uploadReferenceImage(imagePath)
      }

      // Fill prompt (replace task ID placeholder)
      const processedPrompt = taskConfig.prompt.replace(
        /\[Task ID: IMG-TASK-\{taskId\}\]/g,
        `Task ID: ${taskConfig.taskId.slice(0, 8)}`
      )
      await this.fillPrompt(processedPrompt)

      const imagesBeforeSubmit = await this.getGeneratedImageUrls()

      // Submit generation
      await this.submitGeneration()

      // Wait for generation
      const imageUrls = await this.waitForNewGeneration(imagesBeforeSubmit, taskConfig.outputCount)

      // Download images
      let downloadedPaths: string[] = []
      if (imageUrls.length > 0) {
        downloadedPaths = await this.downloadImages(imageUrls, taskOutputPath, tempDownloadPath)
      }

      // Save to database
      const savedCount = await this.saveToDatabase(taskConfig.taskId, downloadedPaths)

      const durationMs = Date.now() - startTime

      this.emitProgress({
        taskId: taskConfig.taskId,
        step: 'COMPLETE',
        message: `Completed! Generated ${savedCount} images`,
        progress: 100,
        assetsGenerated: savedCount
      })

      log.info(`Task ${taskConfig.taskId} completed in ${durationMs}ms`)

      return {
        success: true,
        taskId: taskConfig.taskId,
        assetsGenerated: savedCount,
        outputFolder: taskOutputPath,
        durationMs
      }
    } catch (error) {
      const durationMs = Date.now() - startTime
      const errorMessage = error instanceof Error ? error.message : String(error)

      this.emitProgress({
        taskId: taskConfig.taskId,
        step: 'ERROR',
        message: `Error: ${errorMessage}`,
        progress: 0
      })

      log.error(`Task ${taskConfig.taskId} failed:`, error)

      return {
        success: false,
        taskId: taskConfig.taskId,
        assetsGenerated: 0,
        outputFolder: '',
        error: errorMessage,
        errorCode: error instanceof AutomationError ? error.code : this.shouldStop ? 'USER_STOPPED' : 'EXECUTION_FAILED',
        durationMs
      }
    } finally {
      this.isRunning = false
    }
  }

  async stop(): Promise<void> {
    log.info('Stopping automation...')
    this.shouldStop = true

    if (this.context) {
      await this.context.close()
      this.context = null
    }

    if (this.browser) {
      await this.browser.close()
      this.browser = null
    }

    this.page = null
    this.isRunning = false
    log.info('Automation stopped')
  }

  isActive(): boolean {
    return this.isRunning
  }
}

// Factory function to create automation service
export function createAutomationService(config: BrowserConfig): ChatGPTAutomationService {
  return new ChatGPTAutomationService(config)
}
