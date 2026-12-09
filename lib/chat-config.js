/**
 * Public, build-time configuration for the chat system. These values are
 * intentionally VITE_* (browser-visible) URLs only — no secrets live here.
 */

// Only the chat-specific variable may redirect requests. Falling back to the
// legacy VITE_VERCEL_API_ORIGIN would send local `vite dev` traffic to the
// deployed API, where /api/chat may not exist yet.
const configuredApiOrigin = (import.meta.env.VITE_CHAT_API_ORIGIN || '').replace(/\/$/, '')

export const CHAT_SOCKET_PATH = '/api/chat/socket'

function apiOrigin() {
  if (typeof window === 'undefined') return configuredApiOrigin
  return configuredApiOrigin || window.location.origin
}

export function chatApiUrl(path) {
  return `${apiOrigin()}${path.startsWith('/') ? path : `/${path}`}`
}

/**
 * Socket.IO needs an origin plus its `path` option. Accept either a bare
 * ws(s)://host value or a full ws(s)://host/api/chat/socket value.
 */
export function chatSocketOrigin() {
  if (typeof window === 'undefined') return ''
  const configured = import.meta.env.VITE_CHAT_WS_URL
  try {
    if (configured) {
      const url = new URL(configured)
      return `${url.protocol}//${url.host}`
    }
  } catch {
    // Fall through to the API origin.
  }
  const origin = apiOrigin()
  try {
    const url = new URL(origin)
    return `${url.protocol === 'https:' ? 'wss:' : 'ws:'}//${url.host}`
  } catch {
    return window.location.origin.replace(/^http/, 'ws')
  }
}

/** Where the owner can open the dedicated admin chat inbox. */
export function adminChatUrl() {
  return configuredApiOrigin ? `${configuredApiOrigin}/dashboard/chat` : '/dashboard/chat'
}
