import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export const SESSION_COOKIE = 'chat_session'
export const SESSION_TTL_SECONDS = 12 * 60 * 60
export const LOGIN_LIMIT = 5
export const LOGIN_WINDOW_SECONDS = 15 * 60

const DEFAULT_ORIGINS = [
  'https://carlmagumpara.github.io',
  'https://portfolio-v2-iota-jade.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000'
]

const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
const TOKEN_PATTERN = /^[a-f0-9]{32,128}$/i
const CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
const MESSAGE_ID_PATTERN = /^[a-f0-9]{16,128}$/i

let credentialsCache

export function isProduction() {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)
}

/**
 * Development defaults are admin/admin. Production requires explicit env vars;
 * the service refuses to authenticate rather than silently using weak defaults.
 */
export function getAdminCredentials() {
  if (credentialsCache !== undefined) return credentialsCache
  const username = process.env.CHAT_ADMIN_USERNAME || 'admin'
  const password = process.env.CHAT_ADMIN_PASSWORD || 'admin'
  const explicitlyConfigured = Boolean(process.env.CHAT_ADMIN_USERNAME && process.env.CHAT_ADMIN_PASSWORD)
  if (isProduction() && !explicitlyConfigured) {
    credentialsCache = null
    return null
  }
  credentialsCache = { username, passwordHash: hashPassword(password) }
  return credentialsCache
}

/** Test-only helper so env changes are visible between cases. */
export function resetAuthCache() {
  credentialsCache = undefined
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(String(password), salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.includes(':')) return false
  const [salt, hex] = stored.split(':')
  let expected
  try {
    expected = Buffer.from(hex, 'hex')
  } catch {
    return false
  }
  if (expected.length !== 64) return false
  const actual = scryptSync(String(password), salt, expected.length)
  return timingSafeEqual(expected, actual)
}

export function createToken(size = 32) {
  return randomBytes(size).toString('hex')
}

export function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

export function hashVisitorToken(token) {
  const secret =
    process.env.VISITOR_HASH_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    'dev-only-visitor-hash-secret'
  return createHmac('sha256', secret).update(String(token)).digest('hex')
}

export function parseCookies(header) {
  const result = {}
  if (typeof header !== 'string') return result
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator === -1) continue
    const key = part.slice(0, separator).trim()
    if (!key) continue
    try {
      result[key] = decodeURIComponent(part.slice(separator + 1).trim())
    } catch {
      result[key] = part.slice(separator + 1).trim()
    }
  }
  return result
}

export function serializeSessionCookie(token, { crossSite = false, secure = false, maxAge = SESSION_TTL_SECONDS } = {}) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAge}`,
    crossSite ? 'SameSite=None' : 'SameSite=Lax'
  ]
  // Browsers reject SameSite=None without Secure, so cross-site always implies Secure.
  if (secure || crossSite) parts.push('Secure')
  return parts.join('; ')
}

export function clearSessionCookie({ crossSite = false, secure = false } = {}) {
  return serializeSessionCookie('', { crossSite, secure, maxAge: 0 })
}

/**
 * Only the configured portfolio / Vercel / local dev origins may make credentialed
 * requests. localhost is allowed on any port during local development.
 */
export function allowedOrigin(origin) {
  if (typeof origin !== 'string' || !origin) return false
  const normalized = origin.replace(/\/$/, '')
  const configured = (process.env.CHAT_ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(','))
    .split(',')
    .map((entry) => entry.trim().replace(/\/$/, ''))
    .filter(Boolean)
  if (configured.includes(normalized)) return true
  if (!isProduction() && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(normalized)) return true
  return false
}

export function corsHeaders(origin) {
  if (!allowedOrigin(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin.replace(/\/$/, ''),
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, X-CSRF-Token',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    Vary: 'Origin'
  }
}

export function isCrossSite(req) {
  const origin = req?.headers?.origin
  const host = req?.headers?.host
  if (typeof origin !== 'string' || typeof host !== 'string') return false
  try {
    return new URL(origin).host !== host
  } catch {
    return false
  }
}

export function isSecureRequest(req, origin) {
  if (typeof origin === 'string' && origin.startsWith('https://')) return true
  const forwarded = req?.headers?.['x-forwarded-proto']
  if (typeof forwarded === 'string') return forwarded.split(',')[0].trim() === 'https'
  return Boolean(req?.socket?.encrypted)
}

export function isValidVisitorId(value) {
  return typeof value === 'string' && VISITOR_ID_PATTERN.test(value)
}

export function isValidVisitorToken(value) {
  return typeof value === 'string' && TOKEN_PATTERN.test(value)
}

export function isValidClientId(value) {
  return typeof value === 'string' && CLIENT_ID_PATTERN.test(value)
}

export function isValidMessageId(value) {
  return typeof value === 'string' && MESSAGE_ID_PATTERN.test(value)
}

export function cleanDisplayName(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 40)
}

/** Keeps newlines/tabs, removes other control characters, bounds length. */
export function cleanMessageText(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 2000)
}
