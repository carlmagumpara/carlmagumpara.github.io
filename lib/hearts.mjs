import { createHmac } from 'node:crypto'

// One entry per visitor who has sent at least one heart. Only a secret-scoped
// hash of the client id is stored, so the set can dedupe without keeping raw
// identifiers. Redis key:
//   hearts:users  set  hashed visitor ids -> SCARD is the displayed count
const HEARTS_KEY = 'hearts:users'
const MAX_BODY = 1024
const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
const MAX_COUNT = 1_000_000_000
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
}

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function isValidVisitorId(id) {
  return typeof id === 'string' && ID_PATTERN.test(id)
}

function isValidCount(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_COUNT
}

// Never persist the raw client id; the same secret used by the visitor counter
// keeps heart identities consistent without exposing them.
function hashId(id) {
  const secret = process.env.VISITOR_HASH_SECRET || process.env.UPSTASH_REDIS_REST_TOKEN || ''
  return createHmac('sha256', secret).update(id).digest('hex')
}

// `vite dev` fallback when no Upstash credentials are configured. Module state
// is fine for local development but must never be used on Vercel.
const devUsers = new Set()

function credentials() {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) {
    if (process.env.VERCEL) throw new Error('Upstash credentials are not configured')
    return null
  }
  return { url, token }
}

async function readRemotely(url, token) {
  const response = await fetch(`${url.replace(/\/+$/, '')}/scard/${encodeURIComponent(HEARTS_KEY)}`, {
    headers: { Authorization: `Bearer ${token}` }
  })
  if (!response.ok) throw new Error(`Upstash returned HTTP ${response.status}`)

  const data = await response.json()
  if (data && typeof data === 'object' && 'error' in data) throw new Error(String(data.error))
  const count = Number(data?.result)
  if (!isValidCount(count)) throw new Error('Unexpected Upstash response')
  return count
}

async function recordRemotely(id, url, token) {
  const response = await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify([
      ['SADD', HEARTS_KEY, hashId(id)],
      ['SCARD', HEARTS_KEY]
    ])
  })
  if (!response.ok) throw new Error(`Upstash returned HTTP ${response.status}`)

  const results = await response.json()
  if (!Array.isArray(results)) throw new Error('Unexpected Upstash response')
  for (const entry of results) {
    if (entry && typeof entry === 'object' && 'error' in entry) throw new Error(String(entry.error))
  }
  const count = Number(results[1]?.result)
  if (!isValidCount(count)) throw new Error('Unexpected Upstash response')
  return count
}

function sendJson(response, status, body) {
  response.statusCode = status
  for (const [name, value] of Object.entries(CORS_HEADERS)) response.setHeader(name, value)
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(body))
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = ''
    let tooLarge = false
    request.setEncoding('utf8')
    request.on('data', (chunk) => {
      if (tooLarge) return
      body += chunk
      if (body.length > MAX_BODY) {
        tooLarge = true
        body = ''
        reject(new HttpError(413, 'Payload too large'))
      }
    })
    request.on('end', () => {
      if (!tooLarge) resolve(body.trim())
    })
    request.on('error', reject)
  })
}

function extractId(body) {
  const trimmed = body.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed)?.id ?? ''
    } catch {
      return ''
    }
  }
  return trimmed
}

/**
 * Shared HTTP handler for the unique-heart counter. GET reads the current
 * count; POST adds the visitor once and returns the updated count. Used by the
 * Vercel function (api/hearts.mjs) and mirrored by the Vite dev server.
 */
export function createHeartsHandler() {
  return async function handler(request, response) {
    if (request.method === 'OPTIONS') {
      for (const [name, value] of Object.entries(CORS_HEADERS)) response.setHeader(name, value)
      response.statusCode = 204
      response.end()
      return
    }

    try {
      const creds = credentials()

      if (request.method === 'GET') {
        const count = creds ? await readRemotely(creds.url, creds.token) : devUsers.size
        sendJson(response, 200, { count })
        return
      }

      if (request.method === 'POST') {
        const id = extractId(await readBody(request))
        if (!isValidVisitorId(id)) {
          sendJson(response, 400, { error: 'Invalid visitor id' })
          return
        }
        if (creds) {
          sendJson(response, 200, { count: await recordRemotely(id, creds.url, creds.token) })
        } else {
          devUsers.add(hashId(id))
          sendJson(response, 200, { count: devUsers.size })
        }
        return
      }

      sendJson(response, 405, { error: 'Method not allowed' })
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 503
      if (status === 503) console.error('[hearts] API error:', error)
      sendJson(response, status, {
        error: status === 503 ? 'Counter unavailable' : error instanceof Error ? error.message : 'Bad request'
      })
    }
  }
}
