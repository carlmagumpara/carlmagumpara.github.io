import test from 'node:test'
import assert from 'node:assert/strict'
import { io as connect } from 'socket.io-client'
import { createChatServer, CHAT_SOCKET_PATH } from '../lib/chat-server.mjs'

// Force the in-memory backend so tests never touch a real Redis database.
delete process.env.UPSTASH_REDIS_REST_URL
delete process.env.UPSTASH_REDIS_REST_TOKEN
delete process.env.UPSTASH_REDIS_URL
delete process.env.VERCEL
delete process.env.NODE_ENV

const VISITOR_ID = 'integration-visitor-1'
const VISITOR_TOKEN = 'a'.repeat(64)
const ORIGIN = 'http://localhost:5173'

function waitForEvent(socket, event, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs)
    socket.once(event, (payload) => {
      clearTimeout(timer)
      resolve(payload)
    })
  })
}

function emitWithAck(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve))
}

function socketClient(baseUrl, { cookie, csrf } = {}) {
  const headers = { Origin: ORIGIN }
  if (cookie) headers.Cookie = cookie
  return connect(baseUrl, {
    path: CHAT_SOCKET_PATH,
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: headers,
    auth: csrf ? { csrf } : undefined
  })
}

test('visitor messaging, admin replies, CSRF, authorization and presence', async (t) => {
  const { server, io, close } = createChatServer()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const baseUrl = `http://127.0.0.1:${port}`
  const chatUrl = (path) => `${baseUrl}/api/chat${path}`
  const sockets = []

  t.after(async () => {
    for (const socket of sockets) socket.disconnect()
    await new Promise((resolve) => io.close(resolve))
    await new Promise((resolve) => server.close(resolve))
    close()
  })

  async function request(path, { method = 'GET', body, cookie, csrf, origin = ORIGIN } = {}) {
    const headers = { Origin: origin }
    if (body) headers['Content-Type'] = 'application/json'
    if (cookie) headers.Cookie = cookie
    if (csrf) headers['X-CSRF-Token'] = csrf
    const response = await fetch(chatUrl(path), {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    })
    const data = await response.json()
    return { status: response.status, data, setCookie: response.headers.get('set-cookie') }
  }

  // Protected endpoints and socket events reject unauthenticated callers.
  const anonymous = await request('/conversations')
  assert.equal(anonymous.status, 401)
  const blocked = await request(`/conversations/${VISITOR_ID}/replies`, {
    method: 'POST',
    csrf: 'invalid',
    body: { text: 'nope', clientId: 'client-nope-1' }
  })
  assert.equal(blocked.status, 401)

  // A visitor registers and restores an empty conversation.
  const registered = await request('/visitor', {
    method: 'POST',
    body: { visitorId: VISITOR_ID, token: VISITOR_TOKEN, displayName: 'Ada' }
  })
  assert.equal(registered.status, 200)
  const history = await request('/history', {
    method: 'POST',
    body: { visitorId: VISITOR_ID, token: VISITOR_TOKEN }
  })
  assert.equal(history.status, 200)
  assert.deepEqual(history.data.messages, [])

  // A guessed token cannot read someone else's conversation.
  const intruder = await request('/history', {
    method: 'POST',
    body: { visitorId: VISITOR_ID, token: 'b'.repeat(64) }
  })
  assert.equal(intruder.status, 403)

  // Login requires the development credentials and returns a session cookie.
  const badLogin = await request('/login', {
    method: 'POST',
    body: { username: 'admin', password: 'wrong' }
  })
  assert.equal(badLogin.status, 401)

  const login = await request('/login', {
    method: 'POST',
    origin: baseUrl,
    body: { username: 'admin', password: 'admin' }
  })
  assert.equal(login.status, 200)
  const cookie = login.setCookie.split(';')[0]
  const csrf = login.data.csrf
  assert.match(login.setCookie, /HttpOnly/)
  assert.match(login.setCookie, /SameSite=Lax/)

  const session = await request('/session', { cookie })
  assert.equal(session.status, 200)
  assert.equal(session.data.username, 'admin')

  const noCsrf = await request(`/conversations/${VISITOR_ID}/replies`, {
    method: 'POST',
    cookie,
    body: { text: 'no csrf', clientId: 'client-nocsrf-1' }
  })
  assert.equal(noCsrf.status, 403)

  // Visitor and admin sockets connect with their respective credentials.
  const visitorSocket = socketClient(baseUrl)
  sockets.push(visitorSocket)
  await new Promise((resolve, reject) => {
    visitorSocket.once('connect', resolve)
    visitorSocket.once('connect_error', reject)
  })
  const joined = await emitWithAck(visitorSocket, 'visitor:join', {
    visitorId: VISITOR_ID,
    token: VISITOR_TOKEN,
    displayName: 'Ada'
  })
  assert.equal(joined.ok, true)

  const adminSocket = socketClient(baseUrl, { cookie, csrf })
  sockets.push(adminSocket)
  await new Promise((resolve, reject) => {
    adminSocket.once('connect', resolve)
    adminSocket.once('connect_error', reject)
  })
  const adminJoined = await emitWithAck(adminSocket, 'admin:join', { csrf })
  assert.equal(adminJoined.ok, true)

  // Owner presence flips to online while an admin socket is connected.
  const presence = await request('/presence')
  assert.equal(presence.status, 200)
  assert.equal(presence.data.online, true)

  const visitorEvent = waitForEvent(adminSocket, 'message:new')
  const sent = await emitWithAck(visitorSocket, 'message:send', {
    text: 'Hello from the widget',
    clientId: 'client-message-1'
  })
  assert.equal(sent.ok, true)
  const incoming = await visitorEvent
  assert.equal(incoming.message.text, 'Hello from the widget')
  assert.equal(incoming.sender.name, 'Ada')

  // Duplicate delivery with the same client id is acknowledged but not stored.
  // Wait past the per-socket minimum interval so the rate limiter isn't the
  // reason the second attempt is rejected.
  await new Promise((resolve) => setTimeout(resolve, 700))
  const duplicate = await emitWithAck(visitorSocket, 'message:send', {
    text: 'Hello from the widget',
    clientId: 'client-message-1'
  })
  assert.equal(duplicate.duplicate, true)

  const list = await request('/conversations', { cookie })
  assert.equal(list.status, 200)
  assert.equal(list.data.conversations.length, 1)
  assert.equal(list.data.conversations[0].displayName, 'Ada')
  assert.equal(list.data.conversations[0].unread, 1)

  const replyEvent = waitForEvent(visitorSocket, 'message:new')
  const reply = await request(`/conversations/${VISITOR_ID}/replies`, {
    method: 'POST',
    cookie,
    csrf,
    body: { text: 'Hi Ada, thanks for reaching out', clientId: 'client-reply-1' }
  })
  assert.equal(reply.status, 200)
  const deliveredReply = await replyEvent
  assert.equal(deliveredReply.message.sender, 'admin')
  assert.equal(deliveredReply.message.text, 'Hi Ada, thanks for reaching out')

  const thread = await request(`/conversations/${VISITOR_ID}/messages`, { cookie })
  assert.equal(thread.status, 200)
  assert.equal(thread.data.messages.length, 2)
  assert.equal(thread.data.messages[0].sender, 'visitor')
  assert.equal(thread.data.messages[1].sender, 'admin')

  const afterRead = await request('/conversations', { cookie })
  assert.equal(afterRead.data.conversations[0].unread, 0)

  // The owner can delete a message; CSRF is still required.
  const deleteTarget = `/conversations/${VISITOR_ID}/messages/${incoming.message.id}`
  const deleteNoCsrf = await request(deleteTarget, { method: 'DELETE', cookie })
  assert.equal(deleteNoCsrf.status, 403)
  const notFound = await request(`/conversations/${VISITOR_ID}/messages/${'f'.repeat(32)}`, {
    method: 'DELETE',
    cookie,
    csrf
  })
  assert.equal(notFound.status, 404)

  const visitorDeleted = waitForEvent(visitorSocket, 'message:deleted')
  const adminDeleted = waitForEvent(adminSocket, 'message:deleted')
  const deleted = await request(deleteTarget, { method: 'DELETE', cookie, csrf })
  assert.equal(deleted.status, 200)
  assert.equal(deleted.data.message.id, incoming.message.id)
  assert.equal((await visitorDeleted).messageId, incoming.message.id)
  const adminRemoval = await adminDeleted
  assert.equal(adminRemoval.messageId, incoming.message.id)
  assert.equal(adminRemoval.preview, 'Hi Ada, thanks for reaching out')

  const afterDelete = await request(`/conversations/${VISITOR_ID}/messages`, { cookie })
  assert.equal(afterDelete.data.messages.length, 1)
  assert.equal(afterDelete.data.messages[0].sender, 'admin')

  // The owner can also delete the entire thread in one call.
  const conversationPath = `/conversations/${VISITOR_ID}`
  const conversationNoCsrf = await request(conversationPath, { method: 'DELETE', cookie })
  assert.equal(conversationNoCsrf.status, 403)

  const visitorThreadDeleted = waitForEvent(visitorSocket, 'conversation:deleted')
  const adminThreadDeleted = waitForEvent(adminSocket, 'conversation:deleted')
  const conversationDeleted = await request(conversationPath, { method: 'DELETE', cookie, csrf })
  assert.equal(conversationDeleted.status, 200)
  assert.equal((await visitorThreadDeleted).visitorId, VISITOR_ID)
  assert.equal((await adminThreadDeleted).visitorId, VISITOR_ID)

  const emptyList = await request('/conversations', { cookie })
  assert.equal(emptyList.data.conversations.length, 0)
  const emptyHistory = await request('/history', {
    method: 'POST',
    body: { visitorId: VISITOR_ID, token: VISITOR_TOKEN }
  })
  assert.equal(emptyHistory.data.messages.length, 0)

  // The visitor's identity survives, so a fresh message starts a new thread.
  const restarted = await emitWithAck(visitorSocket, 'message:send', {
    text: 'A fresh start',
    clientId: 'client-restart-1'
  })
  assert.equal(restarted.ok, true)

  // A visitor cannot send admin events.
  const unauthorizedReply = await emitWithAck(visitorSocket, 'message:reply', {
    visitorId: VISITOR_ID,
    text: 'pretend admin',
    clientId: 'client-forged-1'
  })
  assert.equal(unauthorizedReply.ok, false)

  // Presence returns to offline once every admin socket disconnects.
  adminSocket.disconnect()
  await new Promise((resolve) => setTimeout(resolve, 300))
  const offline = await request('/presence')
  assert.equal(offline.data.online, false)

  const logout = await request('/logout', { method: 'POST', cookie, csrf })
  assert.equal(logout.status, 200)
  const afterLogout = await request('/session', { cookie })
  assert.equal(afterLogout.status, 401)
})
