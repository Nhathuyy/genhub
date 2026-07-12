import { ipcMain } from 'electron'
import { PrismaClient } from '@prisma/client'
import log from 'electron-log'

const prisma = new PrismaClient()

interface ParsedUrl {
  gptId: string | null
  conversationId: string | null
  isValid: boolean
  normalizedUrl?: string
}

function parseChatGptUrl(url: string): ParsedUrl {
  try {
    const parsedUrl = new URL(url.trim())
    const isChatGptHost = parsedUrl.hostname === 'chatgpt.com' || parsedUrl.hostname.endsWith('.chatgpt.com')

    if (!isChatGptHost) {
      return { gptId: null, conversationId: null, isValid: false }
    }

    parsedUrl.protocol = 'https:'
    parsedUrl.hash = ''

    // Match patterns like:
    // https://chatgpt.com/g/g-xxx/c/yyy
    // https://chatgpt.com/g/g-p-xxx-name/c/yyy
    // https://chatgpt.com/c/yyy
    const gptMatch = parsedUrl.pathname.match(/\/g\/([^/]+)/i)
    const convMatch = parsedUrl.pathname.match(/\/c\/([a-z0-9-]+)/i)

    return {
      gptId: gptMatch ? decodeURIComponent(gptMatch[1]) : null,
      conversationId: convMatch ? decodeURIComponent(convMatch[1]) : null,
      isValid: !!(gptMatch || convMatch),
      normalizedUrl: parsedUrl.toString()
    }
  } catch {
    return { gptId: null, conversationId: null, isValid: false }
  }
}

export function registerChatSessionHandlers() {
  // Get all chat sessions for a project
  ipcMain.handle('chat-session:getAll', async (_, projectId: string) => {
    try {
      const sessions = await prisma.chatSession.findMany({
        where: { projectId },
        orderBy: { category: 'asc' }
      })
      return sessions
    } catch (error) {
      log.error('Failed to get chat sessions:', error)
      throw error
    }
  })

  // Get session by category
  ipcMain.handle('chat-session:getByCategory', async (_, projectId: string, category: string) => {
    try {
      const session = await prisma.chatSession.findUnique({
        where: { projectId_category: { projectId, category } }
      })
      return session
    } catch (error) {
      log.error('Failed to get chat session by category:', error)
      return null
    }
  })

  // Create or update chat session
  ipcMain.handle('chat-session:upsert', async (_, data: {
    projectId: string
    category: string
    conversationUrl: string
    description?: string
  }) => {
    try {
      const parsed = parseChatGptUrl(data.conversationUrl)
      if (!parsed.isValid) {
        return { success: false, error: 'Invalid ChatGPT URL format' }
      }
      const conversationUrl = parsed.normalizedUrl || data.conversationUrl.trim()

      const session = await prisma.chatSession.upsert({
        where: { projectId_category: { projectId: data.projectId, category: data.category } },
        create: {
          projectId: data.projectId,
          category: data.category,
          conversationUrl,
          gptId: parsed.gptId,
          conversationId: parsed.conversationId,
          description: data.description
        },
        update: {
          conversationUrl,
          gptId: parsed.gptId,
          conversationId: parsed.conversationId,
          description: data.description
        }
      })

      return { success: true, session }
    } catch (error) {
      log.error('Failed to upsert chat session:', error)
      return { success: false, error: String(error) }
    }
  })

  // Delete chat session
  ipcMain.handle('chat-session:delete', async (_, id: string) => {
    try {
      await prisma.chatSession.delete({ where: { id } })
      return { success: true }
    } catch (error) {
      log.error('Failed to delete chat session:', error)
      return { success: false, error: String(error) }
    }
  })

  // Mark session as used
  ipcMain.handle('chat-session:markUsed', async (_, id: string) => {
    try {
      await prisma.chatSession.update({
        where: { id },
        data: { lastUsedAt: new Date() }
      })
      return { success: true }
    } catch (error) {
      log.error('Failed to mark session used:', error)
      return { success: false }
    }
  })

  // Parse URL (helper)
  ipcMain.handle('chat-session:parseUrl', async (_, url: string) => {
    return parseChatGptUrl(url)
  })

  log.info('Chat session handlers registered')
}
