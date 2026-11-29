import http from 'node:http'
import express from 'express'
import { Server } from 'socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import { Redis } from 'ioredis'
import { createChatStore } from './chat-store.mjs'
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  LOGIN_LIMIT,
  LOGIN_WINDOW_SECONDS,
  allowedOrigin,
  clearSessionCookie,
  cleanDisplayName,
  cleanMessageText,
  constantTimeEqual,
  corsHeaders,
  createToken,
  getAdminCredentials,
  hashVisitorToken,
  isCrossSite,
  isSecureRequest,
  isValidClientId,
  isValidMessageId,
  isValidVisitorId,
  isValidVisitorToken,
  parseCookies,
  serializeSessionCookie,
  verifyPassword
} from './chat-auth.mjs'

// Must match the exported function path (api/chat/socket.mjs): Vercel cannot
// upgrade WebSocket connections that go through a rewrite or catch-all route.
export const CHAT_SOCKET_PATH = '/api/chat/socket'
const API_PREFIX = '/api/chat'

const MESSAGE_RATE_LIMIT = 20
const MESSAGE_RATE_WINDOW_SECONDS = 60
const MIN_MESSAGE_INTERVAL_MS = 600
const PRESENCE_TTL_MS = 45_000
const PRESENCE_HEARTBEAT_MS = 15_000

function sendJson(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(body))
}

/**
 * Both the Vercel function and the Vite dev server hand us requests whose URL
 * may or may not still contain /api/chat, so normalise before Express sees it.
 */
function createRequestHandler(app) {
  return function handler(request, response) {
    const url = request.url || '/'
    if (url.startsWith(API_PREFIX + '/')) {
      request.url = url.slice(API_PREFIX.length) || '/'
    } else if (url === API_PREFIX) {
      request.url = '/'
    }
    app(request, response)
  }
}

/**
 * Shared chat service. `api/chat.mjs` calls this with no server argument;
 * `vite dev` passes its own HTTP server so the same routes and sockets work
 * locally. Mirrors the cursor-hub pattern already used in this repo.
 */
export function createChatServer({ server: existingServer } = {}) {
  const store = createChatStore()
  const app = express()

  // CORS + preflight. Credentialed requests require an exact allowed origin.
  app.use((request, response, next) => {
    for (const [name, value] of Object.entries(corsHeaders(request.headers.origin))) {
      response.setHeader(name, value)
    }
    response.setHeader('Cache-Control', 'no-store')
    if (request.method === 'OPTIONS') {
      response.statusCode = 204
      response.end()
      return
    }
    next()
  })

  app.use(express.json({ limit: '16kb' }))

  function cookieOptions(request) {
    return {
      crossSite: isCrossSite(request),
      secure: isSecureRequest(request, request.headers.origin)
    }
  }

  async function adminAuth(request) {
    const token = parseCookies(request.headers.cookie || '')[SESSION_COOKIE]
    if (!token || !/^[a-f0-9]{32,128}$/i.test(token)) return null
    const session = await store.getSession(token)
    if (!session || !session.expiresAt || session.expiresAt <= Date.now()) return null
    // Sliding expiration on real activity.
    await store.saveSession(token, session, SESSION_TTL_SECONDS)
    return { token, session }
  }

  async function requireAdmin(request, response, next) {
    const auth = await adminAuth(request)
    if (!auth) {
      sendJson(response, 401, { error: 'Authentication required' })
      return
    }
    request.chatAuth = auth
    next()
  }

  function requireCsrf(request, response, next) {
    const token = request.headers['x-csrf-token']
    if (!token || !constantTimeEqual(String(token), request.chatAuth.session.csrf)) {
      sendJson(response, 403, { error: 'Invalid CSRF token' })
      return
    }
    next()
  }

  async function requireVisitor(request, response) {
    const body = request.body || {}
    const visitorId = body.visitorId
    const token = body.token
    if (!isValidVisitorId(visitorId) || !isValidVisitorToken(token)) {
      sendJson(response, 400, { error: 'Invalid visitor identity' })
      return null
    }
    const record = await store.getVisitor(visitorId)
    if (record && !constantTimeEqual(record.tokenHash, hashVisitorToken(token))) {
      sendJson(response, 403, { error: 'Visitor identity mismatch' })
      return null
    }
    return { visitorId, token, record }
  }

  // -------------------------------------------------------------------------
  // REST routes
  // -------------------------------------------------------------------------

  app.post('/login', async (request, response) => {
    const ip = String(request.headers['x-forwarded-for'] || request.ip || 'unknown').split(',')[0].trim()
    const ipLimit = await store.rateLimit(`login:ip:${ip}`, LOGIN_LIMIT, LOGIN_WINDOW_SECONDS)
    if (!ipLimit.allowed) {
      sendJson(response, 429, { error: 'Too many login attempts. Please try again later.' })
      return
    }

    const { username, password } = request.body || {}
    const safeUsername = String(username || '').slice(0, 40)
    const userLimit = await store.rateLimit(`login:user:${safeUsername}`, LOGIN_LIMIT, LOGIN_WINDOW_SECONDS)
    if (!userLimit.allowed) {
      sendJson(response, 429, { error: 'Too many login attempts. Please try again later.' })
      return
    }

    const credentials = getAdminCredentials()
    const valid =
      credentials &&
      username === credentials.username &&
      typeof password === 'string' &&
      verifyPassword(password, credentials.passwordHash)

    if (!valid) {
      sendJson(response, 401, { error: 'Invalid username or password' })
      return
    }

    const token = createToken()
    const csrf = createToken(24)
    await store.saveSession(
      token,
      {
        username: credentials.username,
        csrf,
        createdAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000
      },
      SESSION_TTL_SECONDS
    )
    response.setHeader('Set-Cookie', serializeSessionCookie(token, cookieOptions(request)))
    sendJson(response, 200, { authenticated: true, username: credentials.username, csrf })
  })

  app.get('/session', async (request, response) => {
    const auth = await adminAuth(request)
    if (!auth) {
      sendJson(response, 401, { authenticated: false })
      return
    }
    sendJson(response, 200, {
      authenticated: true,
      username: auth.session.username,
      csrf: auth.session.csrf
    })
  })

  app.post('/logout', requireAdmin, requireCsrf, async (request, response) => {
    await store.deleteSession(request.chatAuth.token)
    response.setHeader('Set-Cookie', clearSessionCookie(cookieOptions(request)))
    sendJson(response, 200, { ok: true })
  })

  app.post('/visitor', async (request, response) => {
    const identity = await requireVisitor(request, response)
    if (!identity) return
    const displayName = cleanDisplayName(request.body.displayName) || 'Visitor'
    await store.upsertVisitor({
      id: identity.visitorId,
      tokenHash: hashVisitorToken(identity.token),
      displayName
    })
    sendJson(response, 200, { ok: true, displayName })
  })

  app.post('/history', async (request, response) => {
    const identity = await requireVisitor(request, response)
    if (!identity) return
    // A first-time visitor may race their own registration request; create the
    // record here rather than treating a brand-new conversation as an error.
    const record = identity.record || (await store.upsertVisitor({
      id: identity.visitorId,
      tokenHash: hashVisitorToken(identity.token),
      displayName: 'Visitor'
    }))
    const messages = await store.getMessages(identity.visitorId)
    sendJson(response, 200, {
      messages,
      displayName: record.displayName || 'Visitor',
      unread: await store.getUnread(identity.visitorId)
    })
  })

  app.get('/presence', async (_request, response) => {
    sendJson(response, 200, { online: await store.hasAdminOnline() })
  })

  app.get('/conversations', requireAdmin, async (request, response) => {
    const query = String(request.query.q || '').trim().toLowerCase().slice(0, 80)
    let conversations = await store.getConversationSummaries()
    if (query) {
      conversations = conversations.filter((conversation) =>
        `${conversation.displayName} ${conversation.preview}`.toLowerCase().includes(query)
      )
    }
    sendJson(response, 200, { conversations })
  })

  app.get('/conversations/:visitorId/messages', requireAdmin, async (request, response) => {
    const visitorId = request.params.visitorId
    if (!isValidVisitorId(visitorId)) {
      sendJson(response, 400, { error: 'Invalid visitor id' })
      return
    }
    const visitor = await store.getVisitor(visitorId)
    if (!visitor) {
      sendJson(response, 404, { error: 'Conversation not found' })
      return
    }
    const messages = await store.getMessages(visitorId)
    await store.markRead(visitorId)
    sendJson(response, 200, {
      messages,
      displayName: visitor.displayName || 'Visitor',
      online: await store.isVisitorOnline(visitorId)
    })
  })

  app.post('/conversations/:visitorId/replies', requireAdmin, requireCsrf, async (request, response) => {
    const visitorId = request.params.visitorId
    if (!isValidVisitorId(visitorId)) {
      sendJson(response, 400, { error: 'Invalid visitor id' })
      return
    }
    const visitor = await store.getVisitor(visitorId)
    if (!visitor) {
      sendJson(response, 404, { error: 'Conversation not found' })
      return
    }

    const text = cleanMessageText(request.body?.text)
    const clientId = request.body?.clientId
    if (!text || !isValidClientId(clientId)) {
      sendJson(response, 400, { error: 'Invalid message' })
      return
    }
    if (!(await store.claimMessageId(visitorId, clientId))) {
      sendJson(response, 200, { ok: true, duplicate: true })
      return
    }

    const message = {
      id: createToken(16),
      clientId,
      visitorId,
      sender: 'admin',
      text,
      createdAt: Date.now()
    }
    await store.appendMessage({ visitorId, message, incrementUnread: false })
    io.to(`v:${visitorId}`).emit('message:new', { visitorId, message })
    io.to('admins').emit('message:new', { visitorId, message })
    sendJson(response, 200, { ok: true, message })
  })

  // Owner-only hard delete. The broadcast reaches every admin tab and the
  // visitor's widget so the message disappears everywhere immediately.
  app.delete('/conversations/:visitorId/messages/:messageId', requireAdmin, requireCsrf, async (request, response) => {
    const visitorId = request.params.visitorId
    const messageId = request.params.messageId
    if (!isValidVisitorId(visitorId) || !isValidMessageId(messageId)) {
      sendJson(response, 400, { error: 'Invalid message' })
      return
    }
    const visitor = await store.getVisitor(visitorId)
    if (!visitor) {
      sendJson(response, 404, { error: 'Conversation not found' })
      return
    }
    const deleted = await store.deleteMessage(visitorId, messageId)
    if (!deleted) {
      sendJson(response, 404, { error: 'Message not found' })
      return
    }

    const remaining = await store.getMessages(visitorId)
    const last = remaining[remaining.length - 1] || deleted
    const event = {
      visitorId,
      messageId,
      preview: last.text || '',
      lastMessageAt: last.createdAt || 0,
      unread: await store.getUnread(visitorId)
    }
    io.to('admins').emit('message:deleted', event)
    io.to(`v:${visitorId}`).emit('message:deleted', event)
    sendJson(response, 200, { ok: true, message: deleted, ...event })
  })

  // Owner-only hard delete of an entire thread. The visitor's anonymous record
  // survives so an open widget can still start a fresh conversation.
  app.delete('/conversations/:visitorId', requireAdmin, requireCsrf, async (request, response) => {
    const visitorId = request.params.visitorId
    if (!isValidVisitorId(visitorId)) {
      sendJson(response, 400, { error: 'Invalid visitor id' })
      return
    }
    const visitor = await store.getVisitor(visitorId)
    if (!visitor) {
      sendJson(response, 404, { error: 'Conversation not found' })
      return
    }
    const removed = await store.deleteConversation(visitorId)
    if (!removed) {
      sendJson(response, 404, { error: 'Conversation not found' })
      return
    }
    const event = { visitorId }
    io.to('admins').emit('conversation:deleted', event)
    io.to(`v:${visitorId}`).emit('conversation:deleted', event)
    sendJson(response, 200, { ok: true })
  })

  app.use((error, _request, response, _next) => {
    const tooLarge = error?.type === 'entity.too.large'
    sendJson(response, tooLarge ? 413 : 400, { error: tooLarge ? 'Payload too large' : 'Bad request' })
  })

  // -------------------------------------------------------------------------
  // Socket.IO
  // -------------------------------------------------------------------------

  // Vercel's exported server receives the full /api/chat URL; the dev server
  // has already stripped that prefix. createRequestHandler handles both.
  const server = existingServer || http.createServer()
  if (!existingServer) server.on('request', createRequestHandler(app))

  const io = new Server(server, {
    path: CHAT_SOCKET_PATH,
    transports: ['websocket'],
    cors: {
      origin: (origin, callback) => callback(null, allowedOrigin(origin) ? origin : false),
      credentials: true
    }
  })

  // Cross-instance delivery when Upstash's Redis URL is configured.
  const redisUrl = process.env.UPSTASH_REDIS_URL
  if (redisUrl) {
    try {
      const publisher = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: null })
      const subscriber = publisher.duplicate()
      void Promise.all([publisher.connect(), subscriber.connect()])
        .then(() => io.adapter(createAdapter(publisher, subscriber)))
        .catch((error) => console.error('[chat] Redis adapter unavailable:', error.message))
    } catch (error) {
      console.error('[chat] Redis adapter setup failed:', error.message)
    }
  }

  async function socketAdminAuth(socket) {
    const token = parseCookies(socket.handshake.headers.cookie || '')[SESSION_COOKIE]
    if (!token || !/^[a-f0-9]{32,128}$/i.test(token)) return null
    const session = await store.getSession(token)
    if (!session || !session.expiresAt || session.expiresAt <= Date.now()) return null
    return { token, session }
  }

  function senderOf(socket) {
    return { id: socket.id, name: socket.data.displayName || 'Visitor' }
  }

  io.on('connection', (socket) => {
    void (async () => {
      try {
        socket.emit('presence:owner', { online: await store.hasAdminOnline() })
      } catch {
        socket.emit('presence:owner', { online: false })
      }
    })()

    socket.on('visitor:join', async (payload, ack) => {
      const respond = typeof ack === 'function' ? ack : () => {}
      const visitorId = payload?.visitorId
      const token = payload?.token
      if (!isValidVisitorId(visitorId) || !isValidVisitorToken(token)) {
        respond({ ok: false, error: 'Invalid visitor identity' })
        return
      }
      try {
        let record = await store.getVisitor(visitorId)
        if (!record) {
          record = await store.upsertVisitor({ id: visitorId, tokenHash: hashVisitorToken(token) })
        }
        if (!constantTimeEqual(record.tokenHash, hashVisitorToken(token))) {
          respond({ ok: false, error: 'Invalid visitor identity' })
          return
        }
        const displayName = cleanDisplayName(payload.displayName) || record.displayName || 'Visitor'
        await store.setVisitorName(visitorId, displayName)
        socket.data.role = 'visitor'
        socket.data.visitorId = visitorId
        socket.data.token = token
        socket.data.displayName = displayName
        socket.join(`v:${visitorId}`)
        socket.join('watchers')
        await store.markVisitorOnline(visitorId)
        const messages = await store.getMessages(visitorId)
        const online = await store.hasAdminOnline()
        io.to('admins').emit('visitor:presence', { visitorId, online: true })
        respond({ ok: true, messages, displayName, ownerOnline: online })
      } catch {
        respond({ ok: false, error: 'Could not join conversation' })
      }
    })

    socket.on('message:send', async (payload, ack) => {
      const respond = typeof ack === 'function' ? ack : () => {}
      if (socket.data.role !== 'visitor' || !isValidVisitorId(socket.data.visitorId)) {
        respond({ ok: false, error: 'Not authorized' })
        return
      }
      try {
        const record = await store.getVisitor(socket.data.visitorId)
        if (!record || !constantTimeEqual(record.tokenHash, hashVisitorToken(socket.data.token))) {
          respond({ ok: false, error: 'Not authorized' })
          return
        }
        const text = cleanMessageText(payload?.text)
        const clientId = payload?.clientId
        if (!text || !isValidClientId(clientId)) {
          respond({ ok: false, error: 'Invalid message' })
          return
        }
        const now = Date.now()
        if (now - Number(socket.data.lastMessageAt || 0) < MIN_MESSAGE_INTERVAL_MS) {
          respond({ ok: false, error: 'Please wait a moment before sending again' })
          return
        }
        const limit = await store.rateLimit(`msg:${socket.data.visitorId}`, MESSAGE_RATE_LIMIT, MESSAGE_RATE_WINDOW_SECONDS)
        if (!limit.allowed) {
          respond({ ok: false, error: 'Message limit reached. Please try again shortly.' })
          return
        }
        if (!(await store.claimMessageId(socket.data.visitorId, clientId))) {
          respond({ ok: true, duplicate: true })
          return
        }
        socket.data.lastMessageAt = now
        const message = {
          id: createToken(16),
          clientId,
          visitorId: socket.data.visitorId,
          sender: 'visitor',
          text,
          createdAt: now
        }
        await store.appendMessage({ visitorId: socket.data.visitorId, message, incrementUnread: true })
        const event = { visitorId: socket.data.visitorId, message, sender: senderOf(socket) }
        io.to('admins').emit('message:new', event)
        socket.emit('message:new', event)
        respond({ ok: true, message })
      } catch {
        respond({ ok: false, error: 'Message could not be sent' })
      }
    })

    socket.on('admin:join', async (payload, ack) => {
      const respond = typeof ack === 'function' ? ack : () => {}
      try {
        const auth = await socketAdminAuth(socket)
        if (!auth) {
          respond({ ok: false, error: 'Authentication required' })
          return
        }
        const csrf = payload?.csrf
        if (!csrf || !constantTimeEqual(String(csrf), auth.session.csrf)) {
          respond({ ok: false, error: 'Invalid session' })
          return
        }
        if (socket.data.role !== 'admin') {
          socket.data.role = 'admin'
          socket.data.sessionToken = auth.token
          socket.join('admins')
          socket.join('watchers')
          const wasOnline = await store.hasAdminOnline()
          await store.addAdminSocket(socket.id, Date.now() + PRESENCE_TTL_MS)
          if (!wasOnline) io.to('watchers').emit('presence:owner', { online: true })
        }
        respond({ ok: true, username: auth.session.username })
      } catch {
        respond({ ok: false, error: 'Could not start admin session' })
      }
    })

    socket.on('message:reply', async (payload, ack) => {
      const respond = typeof ack === 'function' ? ack : () => {}
      if (socket.data.role !== 'admin') {
        respond({ ok: false, error: 'Not authorized' })
        return
      }
      try {
        const auth = await socketAdminAuth(socket)
        if (!auth) {
          respond({ ok: false, error: 'Session expired' })
          return
        }
        const visitorId = payload?.visitorId
        if (!isValidVisitorId(visitorId)) {
          respond({ ok: false, error: 'Invalid visitor id' })
          return
        }
        const visitor = await store.getVisitor(visitorId)
        if (!visitor) {
          respond({ ok: false, error: 'Conversation not found' })
          return
        }
        const text = cleanMessageText(payload?.text)
        const clientId = payload?.clientId
        if (!text || !isValidClientId(clientId)) {
          respond({ ok: false, error: 'Invalid message' })
          return
        }
        if (!(await store.claimMessageId(visitorId, clientId))) {
          respond({ ok: true, duplicate: true })
          return
        }
        const message = {
          id: createToken(16),
          clientId,
          visitorId,
          sender: 'admin',
          text,
          createdAt: Date.now()
        }
        await store.appendMessage({ visitorId, message, incrementUnread: false })
        const event = { visitorId, message }
        io.to(`v:${visitorId}`).emit('message:new', event)
        io.to('admins').emit('message:new', event)
        respond({ ok: true, message })
      } catch {
        respond({ ok: false, error: 'Reply could not be sent' })
      }
    })

    socket.on('visitor:typing', (payload) => {
      if (socket.data.role !== 'visitor') return
      socket.to('admins').emit('typing:visitor', {
        visitorId: socket.data.visitorId,
        isTyping: payload?.isTyping === true
      })
    })

    socket.on('admin:typing', (payload) => {
      if (socket.data.role !== 'admin' || !isValidVisitorId(payload?.visitorId)) return
      socket.to(`v:${payload.visitorId}`).emit('typing:admin', { isTyping: payload?.isTyping === true })
    })

    socket.on('disconnect', async () => {
      try {
        if (socket.data.role === 'admin') {
          await store.removeAdminSocket(socket.id)
          if (!(await store.hasAdminOnline())) {
            io.to('watchers').emit('presence:owner', { online: false })
          }
        }
        if (socket.data.role === 'visitor' && isValidVisitorId(socket.data.visitorId)) {
          io.to('admins').emit('visitor:presence', { visitorId: socket.data.visitorId, online: false })
        }
      } catch {
        // Disconnect cleanup is best-effort; TTLs expire stale entries anyway.
      }
    })
  })

  let ownerOnline = false
  const presenceTimer = setInterval(() => {
    void (async () => {
      try {
        const now = Date.now()
        await store.pruneAdminSockets(now)
        for (const client of io.sockets.sockets.values()) {
          if (client.data.role === 'visitor' && isValidVisitorId(client.data.visitorId)) {
            await store.markVisitorOnline(client.data.visitorId)
          }
          if (client.data.role !== 'admin') continue
          // A logout in another tab deletes the session; revoke sockets whose
          // session no longer exists so presence can't stay falsely online.
          const auth = await socketAdminAuth(client)
          if (!auth) {
            await store.removeAdminSocket(client.id)
            client.data.role = ''
            client.leave('admins')
            continue
          }
          await store.addAdminSocket(client.id, now + PRESENCE_TTL_MS)
        }
        const online = await store.hasAdminOnline()
        if (online !== ownerOnline) {
          ownerOnline = online
          io.to('watchers').emit('presence:owner', { online })
        }
      } catch {
        // Presence reconciles again on the next tick.
      }
    })()
  }, PRESENCE_HEARTBEAT_MS)
  presenceTimer.unref?.()

  function close() {
    clearInterval(presenceTimer)
    io.close()
  }

  return { app, server, io, store, handler: createRequestHandler(app), close }
}
