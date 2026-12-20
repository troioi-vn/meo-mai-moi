/**
 * MailHog API utilities for E2E testing
 * Provides methods to interact with MailHog's REST API to retrieve and verify emails
 */

export interface MailHogMessage {
  ID: string
  From: { Relays: null; Mailbox: string; Domain: string; Params: string }
  To: { Relays: null; Mailbox: string; Domain: string; Params: string }[]
  Content: {
    Headers: Record<string, string[]>
    Body: string
    Size: number
    MIME: null
  }
  Created: string
  MIME: MailHogMimePartContainer | null
  Raw: {
    From: string
    To: string[]
    Data: string
    Helo: string
  }
}

export interface MailHogMimePart {
  Body?: string
}

export interface MailHogMimePartContainer {
  Parts?: MailHogMimePart[]
}

export interface MailHogResponse {
  total: number
  count: number
  start: number
  items: MailHogMessage[]
}

export class MailHogClient {
  private baseUrl: string

  constructor(baseUrl = process.env.MAILHOG_API_URL ?? 'http://localhost:8025/api/v2') {
    this.baseUrl = baseUrl
  }

  /**
   * Get all messages from MailHog
   */
  async getMessages(): Promise<MailHogResponse> {
    const response = await fetch(`${this.baseUrl}/messages`)
    if (!response.ok) {
      throw new Error(`MailHog API error: ${String(response.status)} ${response.statusText}`)
    }
    return (await response.json()) as MailHogResponse
  }

  /**
   * Get messages for a specific email address
   */
  async getMessagesForEmail(email: string): Promise<MailHogMessage[]> {
    const messages = await this.getMessages()
    return messages.items.filter((msg) =>
      msg.To.some((to) => `${to.Mailbox}@${to.Domain}` === email)
    )
  }

  /**
   * Get the latest message for a specific email address
   */
  async getLatestMessageForEmail(email: string): Promise<MailHogMessage | null> {
    const messages = await this.getMessagesForEmail(email)
    return messages[0] ?? null
  }

  /**
   * Extract verification URL from email content
   * Looks for Laravel's default email verification URL pattern
   */
  extractVerificationUrl(message: MailHogMessage): string | null {
    const mimeBodies = message.MIME?.Parts?.map((part) => part.Body ?? '') ?? []
    const candidateBodies = [message.Content.Body, message.Raw.Data, ...mimeBodies]

    for (const rawBody of candidateBodies) {
      const body = this.normalizeQuotedPrintable(rawBody)

      // Look for verification URL patterns in both plain text and HTML variants.
      const urlPatterns = [
        /https?:\/\/[^/\s"]+\/password\/reset\/setup\?email=[^#\s]+#[a-zA-Z0-9]{64}/g,
        /https?:\/\/[^/\s"]+\/email\/verify\/\d+\/[a-fA-F0-9]+\?expires=\d+(?:&redirect=[^&\s]+)?&signature=[a-fA-F0-9]+/g,
        /https?:\/\/[^/\s"]+\/verify-email\/[a-zA-Z0-9]+/g,
      ]

      for (const pattern of urlPatterns) {
        const match = body.match(pattern)
        if (match) {
          return match[0]
        }
      }
    }

    return null
  }

  private normalizeQuotedPrintable(body: string): string {
    return body
      .replace(/=\r?\n/g, '')
      .replace(/=([0-9A-F]{2})/gi, (_, hex: string) =>
        String.fromCharCode(Number.parseInt(hex, 16))
      )
      .replace(/&amp;/g, '&')
  }

  /**
   * Wait for an email to arrive for a specific address
   * Polls MailHog API until email is found or timeout is reached
   */
  async waitForEmail(
    email: string,
    options: { timeout?: number; interval?: number; subject?: string } = {}
  ): Promise<MailHogMessage> {
    const { timeout = 30000, interval = 1000, subject } = options
    const startTime = Date.now()

    while (Date.now() - startTime < timeout) {
      const messages = await this.getMessagesForEmail(email)

      let targetMessage = messages[0] // Get latest message

      // Filter by subject if provided
      if (subject && targetMessage) {
        const messageSubject = targetMessage.Content.Headers.Subject?.[0] ?? ''
        if (!messageSubject.includes(subject)) {
          targetMessage = messages.find((msg) => {
            const msgSubject = msg.Content.Headers.Subject?.[0] ?? ''
            return msgSubject.includes(subject)
          })
        }
      }

      if (targetMessage) {
        return targetMessage
      }

      await new Promise((resolve) => setTimeout(resolve, interval))
    }

    throw new Error(
      `Timeout waiting for email to ${email}${subject ? ` with subject "${subject}"` : ''}`
    )
  }

  /**
   * Clear all messages from MailHog
   */
  async clearMessages(): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/messages`, {
        method: 'DELETE',
      })
      // MailHog may return 404 if no messages exist, which is fine
      if (!response.ok && response.status !== 404) {
        throw new Error(`Failed to clear MailHog messages: ${String(response.status)}`)
      }
    } catch (error) {
      // If MailHog is not available or endpoint doesn't exist, just log and continue
      console.warn('Could not clear MailHog messages:', error)
    }
  }

  /**
   * Delete a specific message
   */
  async deleteMessage(messageId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/messages/${messageId}`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      throw new Error(`Failed to delete message ${messageId}: ${String(response.status)}`)
    }
  }
}
