import { chromium, BrowserContext, Cookie } from 'playwright'
import { dialog, BrowserWindow } from 'electron'
import fs from 'fs'
import path from 'path'
import log from 'electron-log'

const MAX_COOKIE_FILE_BYTES = 2 * 1024 * 1024
const CHATGPT_URL = 'https://chatgpt.com/'
const ALLOWED_COOKIE_DOMAINS = ['chatgpt.com', 'openai.com']

export type BrowserLoginStatus =
  | 'LOGGED_IN'
  | 'LOGIN_REQUIRED'
  | 'SESSION_EXPIRED'
  | 'CHALLENGE_REQUIRED'
  | 'INVALID_FILE'
  | 'UNSUPPORTED_FORMAT'
  | 'NO_SUPPORTED_COOKIES'
  | 'PROFILE_LOCKED'
  | 'UNKNOWN_STATE'

export interface BrowserSessionResult {
  status: BrowserLoginStatus
  importedCount?: number
  keptDomains?: string[]
  message?: string
}

function findBrowserExecutable(): string | undefined {
  const possiblePaths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1228', 'chrome-win64', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1228', 'chrome-win', 'chrome.exe')
  ]

  return possiblePaths.find(candidate => fs.existsSync(candidate))
}

function isAllowedDomain(domain: string) {
  const normalized = domain.replace(/^\./, '').toLowerCase()
  return ALLOWED_COOKIE_DOMAINS.some(allowed => normalized === allowed || normalized.endsWith(`.${allowed}`))
}

function normalizeSameSite(value: unknown): 'Strict' | 'Lax' | 'None' | undefined {
  if (typeof value !== 'string') return undefined

  const lowered = value.toLowerCase()
  if (lowered === 'strict') return 'Strict'
  if (lowered === 'lax') return 'Lax'
  if (lowered === 'none' || lowered === 'no_restriction') return 'None'
  return undefined
}

function normalizeCookie(input: any): Cookie | null {
  if (!input || typeof input !== 'object') return null
  if (typeof input.name !== 'string' || typeof input.value !== 'string' || typeof input.domain !== 'string') {
    return null
  }

  if (!input.name || !input.domain || !isAllowedDomain(input.domain)) {
    return null
  }

  const expires = typeof input.expires === 'number'
    ? input.expires
    : typeof input.expirationDate === 'number'
      ? input.expirationDate
      : -1

  if (expires !== -1 && expires <= Math.floor(Date.now() / 1000)) {
    return null
  }

  return {
    name: input.name,
    value: input.value,
    domain: input.domain,
    path: typeof input.path === 'string' && input.path ? input.path : '/',
    expires,
    httpOnly: Boolean(input.httpOnly),
    secure: input.secure !== false,
    sameSite: normalizeSameSite(input.sameSite) || 'Lax'
  }
}

function extractCookieArray(parsed: any): any[] | null {
  if (Array.isArray(parsed)) return parsed
  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.cookies)) return parsed.cookies
  return null
}

function parseCookieFile(filePath: string): BrowserSessionResult & { cookies?: Cookie[] } {
  let realPath: string
  try {
    const lstat = fs.lstatSync(filePath)
    if (lstat.isSymbolicLink()) {
      return { status: 'INVALID_FILE', message: 'Symbolic link cookie files are not supported.' }
    }

    const stat = fs.statSync(filePath)
    if (!stat.isFile() || stat.size > MAX_COOKIE_FILE_BYTES) {
      return { status: 'INVALID_FILE', message: 'Cookie file is invalid or larger than 2 MB.' }
    }

    realPath = fs.realpathSync.native(filePath)
  } catch {
    return { status: 'INVALID_FILE', message: 'Cookie file could not be opened.' }
  }

  let parsed: any
  try {
    parsed = JSON.parse(fs.readFileSync(realPath, 'utf-8'))
  } catch {
    return { status: 'INVALID_FILE', message: 'Cookie file is not valid JSON.' }
  }

  const rawCookies = extractCookieArray(parsed)
  if (!rawCookies) {
    return { status: 'UNSUPPORTED_FORMAT', message: 'Cookie file format is not supported.' }
  }

  const deduped = new Map<string, Cookie>()
  for (const rawCookie of rawCookies) {
    const cookie = normalizeCookie(rawCookie)
    if (!cookie) continue
    deduped.set(`${cookie.domain}|${cookie.path}|${cookie.name}`, cookie)
  }

  const cookies = Array.from(deduped.values())
  if (!cookies.length) {
    return { status: 'NO_SUPPORTED_COOKIES', message: 'No supported ChatGPT/OpenAI cookies were found.' }
  }

  return {
    status: 'UNKNOWN_STATE',
    cookies,
    importedCount: cookies.length,
    keptDomains: Array.from(new Set(cookies.map(cookie => cookie.domain))).sort()
  }
}

async function launchManagedContext(managedProfilePath: string): Promise<BrowserContext> {
  if (!fs.existsSync(managedProfilePath)) {
    fs.mkdirSync(managedProfilePath, { recursive: true })
  }

  try {
    return await chromium.launchPersistentContext(managedProfilePath, {
      headless: false,
      executablePath: findBrowserExecutable(),
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-dev-shm-usage'
      ]
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('Opening in existing browser session')) {
      throw new Error('PROFILE_LOCKED')
    }
    throw error
  }
}

async function clearChatGptCookies(context: BrowserContext) {
  await context.clearCookies({
    domain: /(^|\.)chatgpt\.com$|(^|\.)openai\.com$/
  })
}

async function verifyLogin(context: BrowserContext): Promise<BrowserLoginStatus> {
  const page = await context.newPage()
  try {
    await page.goto(CHATGPT_URL, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(2500)

    const url = page.url().toLowerCase()
    const title = (await page.title().catch(() => '')).toLowerCase()
    const bodyText = (await page.locator('body').innerText({ timeout: 3000 }).catch(() => '')).toLowerCase()

    if (
      url.includes('challenge') ||
      title.includes('just a moment') ||
      bodyText.includes('verify you are human') ||
      bodyText.includes('checking your browser')
    ) {
      return 'CHALLENGE_REQUIRED'
    }

    const loginButtons = await page.locator('button:has-text("Log in"), a:has-text("Log in"), button:has-text("Sign in"), a:has-text("Sign in")').count()
    const promptInputs = await page.locator('[data-testid="prompt-textarea"], textarea, div[contenteditable="true"]').count()
    const userSignals = await page.locator('[data-testid="user-avatar"], [data-testid*="profile"], img[alt*="Avatar"]').count()

    if (promptInputs > 0 || userSignals > 0) return 'LOGGED_IN'
    if (loginButtons > 0 || url.includes('/auth/login')) return 'LOGIN_REQUIRED'
    if (bodyText.includes('session expired') || bodyText.includes('log in again')) return 'SESSION_EXPIRED'
    return 'UNKNOWN_STATE'
  } catch (error) {
    log.warn('Login verification ended without a definitive state:', error)
    return 'UNKNOWN_STATE'
  } finally {
    await page.close().catch(() => undefined)
  }
}

export async function importCookieJsonToManagedProfile(
  parentWindow: BrowserWindow | null,
  managedProfilePath: string
): Promise<BrowserSessionResult> {
  const dialogOptions: Electron.OpenDialogOptions = {
    title: 'Choose cookie.json',
    properties: ['openFile'],
    filters: [{ name: 'Cookie JSON', extensions: ['json'] }]
  }

  const result = parentWindow
    ? await dialog.showOpenDialog(parentWindow, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions)

  if (result.canceled || !result.filePaths[0]) {
    return { status: 'UNKNOWN_STATE', message: 'No file selected.' }
  }

  const parsed = parseCookieFile(result.filePaths[0])
  if (!parsed.cookies) {
    return parsed
  }

  let context: BrowserContext | null = null
  try {
    context = await launchManagedContext(managedProfilePath)
    await clearChatGptCookies(context)
    await context.addCookies(parsed.cookies)

    const status = await verifyLogin(context)
    if (status !== 'LOGGED_IN') {
      await clearChatGptCookies(context)
    }

    return {
      status,
      importedCount: status === 'LOGGED_IN' ? parsed.importedCount : 0,
      keptDomains: status === 'LOGGED_IN' ? parsed.keptDomains : undefined,
      message: status === 'LOGGED_IN' ? 'Logged in.' : 'Cookie import did not produce a logged-in session.'
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'PROFILE_LOCKED') {
      return { status: 'PROFILE_LOCKED', message: 'Managed Tool Profile is currently open. Close it and try again.' }
    }
    log.warn('Cookie import failed:', error instanceof Error ? error.message : String(error))
    return { status: 'UNKNOWN_STATE', message: 'Cookie import failed.' }
  } finally {
    await context?.close().catch(() => undefined)
  }
}

export async function verifyManagedProfileLogin(managedProfilePath: string): Promise<BrowserSessionResult> {
  let context: BrowserContext | null = null
  try {
    context = await launchManagedContext(managedProfilePath)
    const status = await verifyLogin(context)
    return { status }
  } catch (error) {
    if (error instanceof Error && error.message === 'PROFILE_LOCKED') {
      return { status: 'PROFILE_LOCKED', message: 'Managed Tool Profile is currently open. Close it and try again.' }
    }
    return { status: 'UNKNOWN_STATE', message: 'Could not verify login state.' }
  } finally {
    await context?.close().catch(() => undefined)
  }
}

export async function removeManagedProfileChatGptSession(managedProfilePath: string): Promise<BrowserSessionResult> {
  let context: BrowserContext | null = null
  try {
    context = await launchManagedContext(managedProfilePath)
    await clearChatGptCookies(context)
    const status = await verifyLogin(context)
    return {
      status: status === 'LOGGED_IN' ? 'UNKNOWN_STATE' : 'LOGIN_REQUIRED',
      message: 'ChatGPT/OpenAI session removed from Managed Tool Profile.'
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'PROFILE_LOCKED') {
      return { status: 'PROFILE_LOCKED', message: 'Managed Tool Profile is currently open. Close it and try again.' }
    }
    return { status: 'UNKNOWN_STATE', message: 'Could not remove ChatGPT session.' }
  } finally {
    await context?.close().catch(() => undefined)
  }
}
