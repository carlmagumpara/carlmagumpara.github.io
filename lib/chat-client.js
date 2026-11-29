import { io } from 'socket.io-client'
import { CHAT_SOCKET_PATH, chatApiUrl, chatSocketOrigin } from './chat-config'

const VISITOR_ID_KEY = 'chat:visitor-id'
const VISITOR_TOKEN_KEY = 'chat:visitor-token'
const DISPLAY_NAME_KEY = 'chat:display-name'

const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
const TOKEN_PATTERN = /^[a-f0-9]{32,128}$/i

function read(key) {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Private browsing still works for this page session.
  }
}

/** Stable, anonymous identity. The token is the visitor's secret credential. */
export function getVisitorIdentity() {
  let visitorId = read(VISITOR_ID_KEY)
  let token = read(VISITOR_TOKEN_KEY)
  if (!ID_PATTERN.test(visitorId)) {
    visitorId = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
    write(VISITOR_ID_KEY, visitorId)
  }
  if (!TOKEN_PATTERN.test(token)) {
    const bytes = new Uint8Array(32)
    globalThis.crypto?.getRandomValues?.(bytes)
    token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
    if (!TOKEN_PATTERN.test(token)) {
      token = `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`.slice(0, 64)
    }
    write(VISITOR_TOKEN_KEY, token)
  }
  return { visitorId, token }
}

export function getDisplayName() {
  return read(DISPLAY_NAME_KEY)
}

export function setDisplayName(name) {
  write(DISPLAY_NAME_KEY, name)
}

export function uniqueId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export async function apiRequest(path, options = {}) {
  const response = await fetch(chatApiUrl(`/api/chat${path}`), {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  })

  let data = {}
  try {
    data = await response.json()
  } catch {
    // Keep the empty object so callers get a consistent error shape.
  }
  if (!response.ok) {
    const error = new Error(data?.error || `Request failed (${response.status})`)
    error.status = response.status
    throw error
  }
  return data
}

export function createChatSocket({ csrf } = {}) {
  return io(chatSocketOrigin(), {
    path: CHAT_SOCKET_PATH,
    transports: ['websocket'],
    withCredentials: true,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30_000,
    timeout: 10_000,
    auth: csrf ? { csrf } : undefined
  })
}

/** Server connection state normalised for UI display. */
export function socketStatus(socket) {
  if (!socket) return 'offline'
  if (socket.connected) return 'online'
  if (socket.active) return 'connecting'
  return 'offline'
}
