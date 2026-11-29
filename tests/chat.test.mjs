import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SESSION_COOKIE,
  allowedOrigin,
  cleanDisplayName,
  cleanMessageText,
  constantTimeEqual,
  getAdminCredentials,
  hashVisitorToken,
  isValidClientId,
  isValidMessageId,
  isValidVisitorId,
  isValidVisitorToken,
  parseCookies,
  resetAuthCache,
  serializeSessionCookie,
  verifyPassword
} from '../lib/chat-auth.mjs'
import { createChatStore } from '../lib/chat-store.mjs'

// The store uses an in-memory backend unless Upstash env vars are configured.
delete process.env.UPSTASH_REDIS_REST_URL
delete process.env.UPSTASH_REDIS_REST_TOKEN
delete process.env.VERCEL

test('password hashing verifies matching passwords and rejects others', () => {
  const stored = getAdminCredentials().passwordHash
  assert.equal(verifyPassword('admin', stored), true)
  assert.equal(verifyPassword('wrong', stored), false)
  assert.equal(verifyPassword('admin', 'malformed'), false)
})

test('production refuses to use the development admin/admin default', () => {
  resetAuthCache()
  process.env.VERCEL = '1'
  delete process.env.CHAT_ADMIN_USERNAME
  delete process.env.CHAT_ADMIN_PASSWORD
  assert.equal(getAdminCredentials(), null)
  delete process.env.VERCEL
  resetAuthCache()
})

test('input validation and sanitisation', () => {
  assert.equal(isValidVisitorId('12345678'), true)
  assert.equal(isValidVisitorId('short'), false)
  assert.equal(isValidVisitorToken('a'.repeat(64)), true)
  assert.equal(isValidVisitorToken('nope'), false)
  assert.equal(isValidClientId('abc-12345'), true)
  assert.equal(isValidMessageId('a'.repeat(32)), true)
  assert.equal(isValidMessageId('short'), false)
  assert.equal(cleanDisplayName('  Carl\u0007  '), 'Carl')
  assert.equal(cleanMessageText('hello\nworld\u0000'), 'hello\nworld')
  assert.equal(cleanMessageText('x'.repeat(3000)).length, 2000)
  assert.equal(constantTimeEqual('abc', 'abc'), true)
  assert.equal(constantTimeEqual('abc', 'abd'), false)
})

test('visitor tokens are HMAC-hashed with a stable secret', () => {
  const first = hashVisitorToken('a'.repeat(64))
  const second = hashVisitorToken('a'.repeat(64))
  const other = hashVisitorToken('b'.repeat(64))
  assert.equal(first, second)
  assert.notEqual(first, other)
  assert.match(first, /^[a-f0-9]{64}$/)
})

test('cookies are HTTP-only and cross-site cookies are Secure + SameSite=None', () => {
  const sameSite = parseCookies(serializeSessionCookie('token123', { maxAge: 60 }))
  assert.equal(sameSite[SESSION_COOKIE], 'token123')
  const header = serializeSessionCookie('token123', { crossSite: true })
  assert.match(header, /HttpOnly/)
  assert.match(header, /SameSite=None/)
  assert.match(header, /Secure/)
})

test('only configured origins are allowed', () => {
  process.env.CHAT_ALLOWED_ORIGINS = 'https://carlmagumpara.github.io, http://localhost:5173'
  assert.equal(allowedOrigin('https://carlmagumpara.github.io'), true)
  assert.equal(allowedOrigin('http://localhost:5173'), true)
  assert.equal(allowedOrigin('https://evil.example.com'), false)
  delete process.env.CHAT_ALLOWED_ORIGINS
})

test('store persists messages, unread counts and conversation summaries', async () => {
  const store = createChatStore()
  const visitorId = 'visitor-0001'
  const tokenHash = hashVisitorToken('a'.repeat(64))

  await store.upsertVisitor({ id: visitorId, tokenHash, displayName: 'Ada' })

  const first = {
    id: 'msg-1',
    clientId: 'client-0001',
    visitorId,
    sender: 'visitor',
    text: 'Hello there',
    createdAt: 1_000
  }
  const second = {
    id: 'msg-2',
    clientId: 'client-0002',
    visitorId,
    sender: 'admin',
    text: 'Hi Ada',
    createdAt: 2_000
  }

  assert.equal(await store.claimMessageId(visitorId, first.clientId), true)
  assert.equal(await store.claimMessageId(visitorId, first.clientId), false)

  await store.appendMessage({ visitorId, message: first, incrementUnread: true })
  await store.appendMessage({ visitorId, message: second, incrementUnread: false })

  assert.deepEqual(await store.getMessages(visitorId), [first, second])
  assert.equal(await store.getUnread(visitorId), 1)

  const summaries = await store.getConversationSummaries()
  assert.equal(summaries.length, 1)
  assert.equal(summaries[0].displayName, 'Ada')
  assert.equal(summaries[0].preview, 'Hi Ada')
  assert.equal(summaries[0].unread, 1)

  await store.markRead(visitorId)
  assert.equal(await store.getUnread(visitorId), 0)
})

test('store deletes messages by id and keeps conversation summaries in sync', async () => {
  const store = createChatStore()
  const visitorId = 'visitor-0002'
  await store.upsertVisitor({
    id: visitorId,
    tokenHash: hashVisitorToken('c'.repeat(64)),
    displayName: 'Grace'
  })

  const messages = [
    { id: 'msg-a', clientId: 'client-a', visitorId, sender: 'visitor', text: 'First', createdAt: 1_000 },
    { id: 'msg-b', clientId: 'client-b', visitorId, sender: 'admin', text: 'Second', createdAt: 2_000 },
    { id: 'msg-c', clientId: 'client-c', visitorId, sender: 'visitor', text: 'Third', createdAt: 3_000 }
  ]
  for (const message of messages) await store.appendMessage({ visitorId, message })

  assert.equal((await store.deleteMessage(visitorId, 'missing')), null)
  assert.equal((await store.deleteMessage(visitorId, 'msg-b')).id, 'msg-b')
  assert.deepEqual(await store.getMessages(visitorId), [messages[0], messages[2]])

  // The newest message was the head of the list; the preview must fall back.
  assert.equal((await store.deleteMessage(visitorId, 'msg-c')).id, 'msg-c')
  const summaries = await store.getConversationSummaries()
  assert.equal(summaries[0].preview, 'First')
  assert.equal(summaries[0].lastMessageAt, 1_000)

  const visitor = await store.getVisitor(visitorId)
  assert.equal(visitor.messageCount, 1)
})

test('store deletes a whole conversation but preserves the visitor identity', async () => {
  const store = createChatStore()
  const visitorId = 'visitor-0003'
  const tokenHash = hashVisitorToken('d'.repeat(64))
  await store.upsertVisitor({ id: visitorId, tokenHash, displayName: 'Linus' })

  await store.appendMessage({
    visitorId,
    message: { id: 'msg-x', clientId: 'client-x', visitorId, sender: 'visitor', text: 'Hello', createdAt: 1_000 },
    incrementUnread: true
  })
  await store.appendMessage({
    visitorId,
    message: { id: 'msg-y', clientId: 'client-y', visitorId, sender: 'admin', text: 'Hi', createdAt: 2_000 }
  })
  assert.equal((await store.getMessages(visitorId)).length, 2)

  assert.equal(await store.deleteConversation(visitorId), true)
  assert.deepEqual(await store.getMessages(visitorId), [])
  assert.equal(await store.getUnread(visitorId), 0)
  assert.deepEqual(await store.getConversationSummaries(), [])

  const visitor = await store.getVisitor(visitorId)
  assert.equal(visitor.tokenHash, tokenHash)
  assert.equal(visitor.messageCount, 0)
  // A second delete has nothing left to remove.
  assert.equal(await store.deleteConversation(visitorId), false)
})

test('store enforces rate limits and tracks admin presence', async () => {
  const store = createChatStore()
  const key = `test-${Date.now()}`
  for (let index = 0; index < 3; index++) assert.equal((await store.rateLimit(key, 3, 60)).allowed, true)
  assert.equal((await store.rateLimit(key, 3, 60)).allowed, false)

  assert.equal(await store.hasAdminOnline(), false)
  await store.addAdminSocket('socket-1', Date.now() + 45_000)
  assert.equal(await store.hasAdminOnline(), true)
  await store.removeAdminSocket('socket-1')
  assert.equal(await store.hasAdminOnline(), false)
})
