/**
 * Persistence for the chat system. Uses the existing Upstash Redis REST
 * credentials so no new service is needed. `vite dev` falls back to an
 * in-memory implementation with the same command surface; that fallback is
 * never used on Vercel.
 */

const INBOX_KEY = 'chat:inbox'
const ADMIN_PRESENCE_KEY = 'chat:presence:admins'
const MAX_MESSAGES = 500
const MAX_CONVERSATIONS = 200
const MESSAGE_ID_TTL_SECONDS = 7 * 24 * 60 * 60
const VISITOR_PRESENCE_TTL_SECONDS = 45

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  return { url: url ? url.replace(/\/+$/, '') : '', token: token || '' }
}

async function redisCommand(...args) {
  const { url, token } = redisConfig()
  if (!url || !token) throw new Error('Upstash credentials are not configured')
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  })
  if (!response.ok) throw new Error(`Upstash returned HTTP ${response.status}`)
  const data = await response.json()
  if (data && typeof data === 'object' && 'error' in data) throw new Error(String(data.error))
  return data?.result
}

async function redisPipeline(commands) {
  const { url, token } = redisConfig()
  if (!url || !token) throw new Error('Upstash credentials are not configured')
  const response = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands)
  })
  if (!response.ok) throw new Error(`Upstash returned HTTP ${response.status}`)
  const results = await response.json()
  if (!Array.isArray(results)) throw new Error('Unexpected Upstash response')
  return results.map((entry) => {
    if (entry && typeof entry === 'object' && 'error' in entry) throw new Error(String(entry.error))
    return entry?.result
  })
}

// ---------------------------------------------------------------------------
// Minimal in-memory Redis substitute used only by `vite dev`.
// ---------------------------------------------------------------------------
function createMemoryBackend() {
  const strings = new Map()
  const lists = new Map()
  const zsets = new Map()

  function live(key) {
    const entry = strings.get(key)
    if (!entry) return null
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      strings.delete(key)
      return null
    }
    return entry.value
  }

  function put(key, value, ttl) {
    strings.set(key, {
      value: String(value),
      expiresAt: ttl ? Date.now() + Number(ttl) * 1000 : null
    })
  }

  function list(key) {
    if (!lists.has(key)) lists.set(key, [])
    return lists.get(key)
  }

  function zset(key) {
    if (!zsets.has(key)) zsets.set(key, new Map())
    return zsets.get(key)
  }

  function bound(value) {
    const raw = String(value)
    if (raw === '-inf') return { value: -Infinity, exclusive: false }
    if (raw === '+inf') return { value: Infinity, exclusive: false }
    if (raw.startsWith('(')) return { value: Number(raw.slice(1)), exclusive: true }
    return { value: Number(raw), exclusive: false }
  }

  function inRange(score, min, max) {
    const low = bound(min)
    const high = bound(max)
    const aboveLow = low.exclusive ? score > low.value : score >= low.value
    const belowHigh = high.exclusive ? score < high.value : score <= high.value
    return aboveLow && belowHigh
  }

  function command(...args) {
    const name = String(args[0]).toUpperCase()
    const rest = args.slice(1)

    switch (name) {
      case 'GET':
        return live(rest[0])
      case 'SET': {
        const [key, value, ...options] = rest
        let ttl = null
        let nx = false
        for (let index = 0; index < options.length; index++) {
          const option = String(options[index]).toUpperCase()
          if (option === 'EX') ttl = Number(options[index + 1])
          if (option === 'NX') nx = true
        }
        if (nx && live(key) !== null) return null
        put(key, value, ttl)
        return 'OK'
      }
      case 'DEL': {
        const key = rest[0]
        const existed = live(key) !== null || lists.has(key) || zsets.has(key)
        strings.delete(key)
        lists.delete(key)
        zsets.delete(key)
        return existed ? 1 : 0
      }
      case 'EXPIRE': {
        const [key, ttl] = rest
        const entry = strings.get(key)
        if (!entry || (entry.expiresAt && entry.expiresAt <= Date.now())) return 0
        entry.expiresAt = Date.now() + Number(ttl) * 1000
        return 1
      }
      case 'INCR': {
        const key = rest[0]
        const next = Number(live(key) || 0) + 1
        put(key, next)
        return next
      }
      case 'ZADD': {
        const [key, score, member] = rest
        const set = zset(key)
        const existed = set.has(String(member))
        set.set(String(member), Number(score))
        return existed ? 0 : 1
      }
      case 'ZREM': {
        const [key, member] = rest
        return zset(key).delete(String(member)) ? 1 : 0
      }
      case 'ZSCORE': {
        const [key, member] = rest
        const score = zset(key).get(String(member))
        return score === undefined ? null : String(score)
      }
      case 'ZRANGE':
      case 'ZREVRANGE': {
        const [key, start, stop, withScores] = rest
        const entries = [...zset(key).entries()].sort(
          (left, right) => left[1] - right[1] || left[0].localeCompare(right[0])
        )
        if (name === 'ZREVRANGE') entries.reverse()
        const from = Number(start)
        const to = Number(stop)
        const slice = entries.slice(from, to === -1 ? undefined : to + 1)
        if (String(withScores || '').toUpperCase() === 'WITHSCORES') {
          return slice.flatMap(([member, score]) => [member, String(score)])
        }
        return slice.map(([member]) => member)
      }
      case 'ZCOUNT': {
        const [, min, max] = rest
        let count = 0
        for (const score of zset(rest[0]).values()) {
          if (inRange(score, min, max)) count++
        }
        return count
      }
      case 'ZREMRANGEBYSCORE': {
        const [key, min, max] = rest
        const set = zset(key)
        let removed = 0
        for (const [member, score] of set) {
          if (inRange(score, min, max)) {
            set.delete(member)
            removed++
          }
        }
        return removed
      }
      case 'LPUSH': {
        const [key, ...values] = rest
        const target = list(key)
        for (const value of values) target.unshift(String(value))
        return target.length
      }
      case 'LRANGE': {
        const [key, start, stop] = rest
        const target = list(key)
        const from = Number(start)
        const to = Number(stop)
        return target.slice(from, to === -1 ? undefined : to + 1)
      }
      case 'LTRIM': {
        const [key, start, stop] = rest
        const target = list(key)
        const from = Number(start)
        const to = Number(stop)
        lists.set(key, target.slice(from, to === -1 ? undefined : to + 1))
        return 'OK'
      }
      case 'LINDEX': {
        const [key, index] = rest
        return list(key)[Number(index)] ?? null
      }
      case 'LREM': {
        const [key, count, value] = rest
        const target = list(key)
        let remaining = Number(count)
        let removed = 0
        if (remaining >= 0) {
          for (let index = 0; index < target.length && remaining > 0; ) {
            if (target[index] === String(value)) {
              target.splice(index, 1)
              removed++
              remaining--
            } else {
              index++
            }
          }
        } else {
          remaining = Math.abs(remaining)
          for (let index = target.length - 1; index >= 0 && remaining > 0; index--) {
            if (target[index] === String(value)) {
              target.splice(index, 1)
              removed++
              remaining--
            }
          }
        }
        lists.set(key, target)
        return removed
      }
      case 'EXISTS':
        return live(rest[0]) !== null ? 1 : 0
      default:
        return null
    }
  }

  function pipeline(commands) {
    return commands.map(([name, ...rest]) => command(name, ...rest))
  }

  return { command, pipeline }
}

function parse(value) {
  if (typeof value !== 'string' || !value) return null
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

const visitorKey = (id) => `chat:visitor:${id}`
const messagesKey = (id) => `chat:messages:${id}`
const unreadKey = (id) => `chat:unread:${id}`
const presenceKey = (id) => `chat:presence:visitor:${id}`
const sessionKey = (token) => `chat:session:${token}`

export function createChatStore() {
  const { url, token } = redisConfig()
  const remote = Boolean(url && token)
  if (!remote && process.env.VERCEL) {
    throw new Error('Chat persistence is not configured: missing Upstash credentials')
  }
  const backend = remote ? { command: redisCommand, pipeline: redisPipeline } : createMemoryBackend()
  const { command, pipeline } = backend

  async function getVisitor(id) {
    return parse(await command('GET', visitorKey(id)))
  }

  async function upsertVisitor({ id, tokenHash, displayName }) {
    const existing = await getVisitor(id)
    const now = Date.now()
    const record = existing || {
      id,
      tokenHash: '',
      displayName: '',
      createdAt: now,
      lastSeenAt: now,
      lastMessageAt: 0,
      messageCount: 0
    }
    if (tokenHash) record.tokenHash = tokenHash
    if (displayName) record.displayName = displayName
    record.lastSeenAt = now
    await command('SET', visitorKey(id), JSON.stringify(record))
    return record
  }

  async function touchVisitor(id) {
    const record = await getVisitor(id)
    if (!record) return
    record.lastSeenAt = Date.now()
    await command('SET', visitorKey(id), JSON.stringify(record))
  }

  async function setVisitorName(id, displayName) {
    const record = await getVisitor(id)
    if (!record || !displayName) return
    record.displayName = displayName
    await command('SET', visitorKey(id), JSON.stringify(record))
  }

  async function appendMessage({ visitorId, message, incrementUnread = false }) {
    const commands = [
      ['LPUSH', messagesKey(visitorId), JSON.stringify(message)],
      ['LTRIM', messagesKey(visitorId), 0, MAX_MESSAGES - 1],
      ['ZADD', INBOX_KEY, String(message.createdAt), visitorId]
    ]
    if (incrementUnread) commands.push(['INCR', unreadKey(visitorId)])
    const record = await getVisitor(visitorId)
    if (record) {
      record.lastMessageAt = message.createdAt
      record.messageCount = Number(record.messageCount || 0) + 1
      record.lastSeenAt = Date.now()
      commands.push(['SET', visitorKey(visitorId), JSON.stringify(record)])
    }
    await pipeline(commands)
  }

  async function getMessages(visitorId, limit = MAX_MESSAGES) {
    const raw = await command('LRANGE', messagesKey(visitorId), 0, Math.max(0, limit - 1))
    if (!Array.isArray(raw)) return []
    return raw.map(parse).filter(Boolean).reverse()
  }

  /**
   * Remove one message by its server id. Messages are stored as JSON strings in
   * a list, so we first read the exact stored value and LREM that single entry.
   * Also keeps the conversation summary (newest preview/score) in sync when the
   * deleted message was the most recent one.
   */
  async function deleteMessage(visitorId, messageId) {
    if (!visitorId || !messageId) return null
    const raw = await command('LRANGE', messagesKey(visitorId), 0, -1)
    if (!Array.isArray(raw)) return null
    const index = raw.findIndex((entry) => parse(entry)?.id === messageId)
    if (index === -1) return null

    const deleted = parse(raw[index])
    const commands = [['LREM', messagesKey(visitorId), 1, raw[index]]]

    // The list is newest-first (LPUSH). Refresh the inbox score/preview when
    // the head was removed so the conversation sorts by its real last message.
    if (index === 0) {
      const nextNewest = parse(raw[1])
      if (nextNewest) {
        commands.push(['ZADD', INBOX_KEY, String(nextNewest.createdAt || 0), visitorId])
      } else {
        commands.push(['ZREM', INBOX_KEY, visitorId])
      }
    }

    const record = await getVisitor(visitorId)
    if (record && Number(record.messageCount) > 0) {
      record.messageCount = Number(record.messageCount) - 1
      record.lastSeenAt = Date.now()
      commands.push(['SET', visitorKey(visitorId), JSON.stringify(record)])
    }

    await pipeline(commands)
    return deleted
  }

  /**
   * Hard-delete an entire thread. The anonymous visitor record is deliberately
   * kept: it holds the token hash that authorises the widget, so removing it
   * would leave an open widget unable to start a new conversation. Only the
   * messages, unread counter and inbox entry are discarded.
   */
  async function deleteConversation(visitorId) {
    if (!visitorId) return false
    const head = await command('LRANGE', messagesKey(visitorId), 0, 0)
    if (!Array.isArray(head) || head.length === 0) return false

    const commands = [
      ['DEL', messagesKey(visitorId)],
      ['DEL', unreadKey(visitorId)],
      ['ZREM', INBOX_KEY, visitorId]
    ]
    const record = await getVisitor(visitorId)
    if (record) {
      record.messageCount = 0
      record.lastMessageAt = 0
      record.lastSeenAt = Date.now()
      commands.push(['SET', visitorKey(visitorId), JSON.stringify(record)])
    }
    await pipeline(commands)
    return true
  }

  async function getUnread(visitorId) {
    return Number((await command('GET', unreadKey(visitorId))) || 0) || 0
  }

  async function markRead(visitorId) {
    await command('DEL', unreadKey(visitorId))
  }

  async function getConversationSummaries() {
    const entries = await command('ZREVRANGE', INBOX_KEY, 0, MAX_CONVERSATIONS - 1, 'WITHSCORES')
    const ids = []
    if (Array.isArray(entries)) {
      for (let index = 0; index + 1 < entries.length; index += 2) ids.push(entries[index])
    }
    if (!ids.length) return []

    const commands = []
    for (const id of ids) {
      commands.push(['GET', visitorKey(id)])
      commands.push(['LINDEX', messagesKey(id), 0])
      commands.push(['GET', unreadKey(id)])
      commands.push(['EXISTS', presenceKey(id)])
    }
    const results = await pipeline(commands)
    return ids.map((id, index) => {
      const offset = index * 4
      const visitor = parse(results[offset])
      const last = parse(results[offset + 1])
      return {
        visitorId: id,
        displayName: visitor?.displayName || 'Visitor',
        preview: last?.text || '',
        lastMessageAt: last?.createdAt || Number(entries[index * 2 + 1]) || 0,
        unread: Number(results[offset + 2]) || 0,
        online: Number(results[offset + 3]) > 0
      }
    })
  }

  async function saveSession(sessionToken, data, ttlSeconds) {
    await command('SET', sessionKey(sessionToken), JSON.stringify(data), 'EX', ttlSeconds)
  }

  async function getSession(sessionToken) {
    return parse(await command('GET', sessionKey(sessionToken)))
  }

  async function deleteSession(sessionToken) {
    await command('DEL', sessionKey(sessionToken))
  }

  async function rateLimit(key, limit, windowSeconds) {
    const count = Number(await command('INCR', `chat:rl:${key}`))
    if (count === 1) await command('EXPIRE', `chat:rl:${key}`, windowSeconds)
    return { allowed: count <= limit, remaining: Math.max(0, limit - count), retryAfter: windowSeconds }
  }

  async function pruneAdminSockets(now) {
    await command('ZREMRANGEBYSCORE', ADMIN_PRESENCE_KEY, '-inf', String(now))
  }

  async function addAdminSocket(socketId, expiresAt) {
    await command('ZADD', ADMIN_PRESENCE_KEY, String(expiresAt), socketId)
  }

  async function removeAdminSocket(socketId) {
    await command('ZREM', ADMIN_PRESENCE_KEY, socketId)
  }

  async function hasAdminOnline() {
    const now = Date.now()
    await pruneAdminSockets(now)
    const count = Number(await command('ZCOUNT', ADMIN_PRESENCE_KEY, `(${now}`, '+inf'))
    return count > 0
  }

  async function markVisitorOnline(visitorId) {
    await command('SET', presenceKey(visitorId), '1', 'EX', VISITOR_PRESENCE_TTL_SECONDS)
  }

  async function isVisitorOnline(visitorId) {
    return Number(await command('EXISTS', presenceKey(visitorId))) > 0
  }

  async function claimMessageId(visitorId, clientId) {
    const result = await command(
      'SET',
      `chat:msgid:${visitorId}:${clientId}`,
      '1',
      'EX',
      MESSAGE_ID_TTL_SECONDS,
      'NX'
    )
    return result === 'OK'
  }

  return {
    getVisitor,
    upsertVisitor,
    touchVisitor,
    setVisitorName,
    appendMessage,
    getMessages,
    deleteMessage,
    deleteConversation,
    getUnread,
    markRead,
    getConversationSummaries,
    saveSession,
    getSession,
    deleteSession,
    rateLimit,
    pruneAdminSockets,
    addAdminSocket,
    removeAdminSocket,
    hasAdminOnline,
    markVisitorOnline,
    isVisitorOnline,
    claimMessageId
  }
}
