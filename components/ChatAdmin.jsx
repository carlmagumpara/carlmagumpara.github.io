import { useCallback, useEffect, useRef, useState } from 'react'
import { FaArrowLeft, FaPaperPlane, FaSearch, FaSignOutAlt, FaTrash } from 'react-icons/fa'
import { cn } from '../lib/cn'
import { adminChatUrl } from '../lib/chat-config'
import { apiRequest, createChatSocket, socketStatus, uniqueId } from '../lib/chat-client'

const TYPING_VISIBLE_MS = 3000

function formatTime(timestamp) {
  try {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function formatConversationTime(timestamp) {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return formatTime(timestamp)
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export function ChatAdmin({ embedded = false } = {}) {
  const [phase, setPhase] = useState('checking')
  const [credentials, setCredentials] = useState({ username: '', password: '' })
  const [session, setSession] = useState(null)
  const [loginError, setLoginError] = useState('')
  const [busy, setBusy] = useState(false)

  const [conversations, setConversations] = useState([])
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [messages, setMessages] = useState([])
  const [selectedName, setSelectedName] = useState('Visitor')
  const [selectedOnline, setSelectedOnline] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [deletingConversation, setDeletingConversation] = useState(false)
  const [typing, setTyping] = useState(false)
  const [status, setStatus] = useState('offline')
  const [error, setError] = useState('')

  const socketRef = useRef(null)
  const seenRef = useRef(new Set())
  const endRef = useRef(null)
  const sessionRef = useRef(null)
  const selectedRef = useRef(null)
  const typingTimerRef = useRef(null)
  const lastTypingSentRef = useRef(0)

  useEffect(() => {
    let cancelled = false
    void apiRequest('/session')
      .then((data) => {
        if (cancelled) return
        if (data.authenticated) {
          setSession({ username: data.username, csrf: data.csrf })
        } else {
          setPhase('login')
        }
      })
      .catch(() => {
        if (!cancelled) setPhase('login')
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    sessionRef.current = session
  }, [session])

  useEffect(() => {
    selectedRef.current = selectedId
  }, [selectedId])

  const loadConversations = useCallback(async () => {
    try {
      const data = await apiRequest('/conversations')
      if (Array.isArray(data.conversations)) setConversations(data.conversations)
    } catch (requestError) {
      if (requestError.status === 401) {
        setPhase('login')
        setSession(null)
        return
      }
      setError('Could not refresh the conversation list.')
    }
  }, [])

  useEffect(() => {
    if (!session) return undefined
    setPhase('inbox')
    void loadConversations()

    const socket = createChatSocket({ csrf: session.csrf })
    socketRef.current = socket

    function join() {
      socket.emit('admin:join', { csrf: session.csrf }, (result) => {
        if (!result?.ok) {
          setError(result?.error || 'Admin session could not be started.')
          if (result?.error === 'Authentication required') {
            setPhase('login')
            setSession(null)
          }
        }
      })
    }

    socket.on('connect', join)
    socket.on('reconnect', join)
    socket.on('disconnect', () => setStatus('offline'))
    socket.on('connect_error', () => setStatus('offline'))
    socket.io.on('reconnect_attempt', () => setStatus('connecting'))

    socket.on('message:new', (event) => {
      const visitorId = event?.visitorId
      const message = event?.message
      if (!visitorId || !message) return
      seenRef.current.add(message.id)
      if (selectedRef.current === visitorId) {
        setMessages((previous) => {
          if (previous.some((item) => item.id === message.id)) return previous
          // The socket broadcast can beat the REST reply response; drop the
          // optimistic copy with the same client id instead of duplicating it.
          const withoutOptimistic = previous.filter((item) => item.clientId !== message.clientId)
          return [...withoutOptimistic, message]
        })
      } else {
        setConversations((previous) =>
          previous.map((conversation) =>
            conversation.visitorId === visitorId
              ? {
                  ...conversation,
                  preview: message.text,
                  lastMessageAt: message.createdAt,
                  unread: message.sender === 'visitor' ? Number(conversation.unread || 0) + 1 : conversation.unread
                }
              : conversation
          )
        )
      }
      setConversations((previous) => {
        const exists = previous.some((conversation) => conversation.visitorId === visitorId)
        if (exists) return previous
        return [
          {
            visitorId,
            displayName: 'Visitor',
            preview: message.text,
            lastMessageAt: message.createdAt,
            unread: message.sender === 'visitor' ? 1 : 0,
            online: false
          },
          ...previous
        ]
      })
    })

    socket.on('message:deleted', (event) => {
      const visitorId = event?.visitorId
      const messageId = event?.messageId
      if (!visitorId || !messageId) return
      seenRef.current.delete(messageId)
      if (selectedRef.current === visitorId) {
        setMessages((previous) => previous.filter((item) => item.id !== messageId))
      }
      setConversations((previous) =>
        previous.map((conversation) =>
          conversation.visitorId === visitorId
            ? {
                ...conversation,
                preview: event.preview || '',
                lastMessageAt: event.lastMessageAt || conversation.lastMessageAt,
                unread: Number(event.unread) || 0
              }
            : conversation
        )
      )
    })

    socket.on('conversation:deleted', (event) => {
      const visitorId = event?.visitorId
      if (!visitorId) return
      setConversations((previous) => previous.filter((conversation) => conversation.visitorId !== visitorId))
      if (selectedRef.current === visitorId) {
        setSelectedId(null)
        setMessages([])
        setSelectedName('Visitor')
        setSelectedOnline(false)
        setTyping(false)
      }
    })

    socket.on('typing:visitor', (event) => {
      if (event?.visitorId !== selectedRef.current) return
      if (!event.isTyping) {
        setTyping(false)
        return
      }
      setTyping(true)
      clearTimeout(typingTimerRef.current)
      typingTimerRef.current = setTimeout(() => setTyping(false), TYPING_VISIBLE_MS)
    })

    socket.on('visitor:presence', (event) => {
      if (!event?.visitorId) return
      setConversations((previous) =>
        previous.map((conversation) =>
          conversation.visitorId === event.visitorId ? { ...conversation, online: Boolean(event.online) } : conversation
        )
      )
      if (selectedRef.current === event.visitorId) setSelectedOnline(Boolean(event.online))
    })

    const refreshTimer = setInterval(() => void loadConversations(), 20_000)

    return () => {
      clearInterval(refreshTimer)
      clearTimeout(typingTimerRef.current)
      socket.removeAllListeners()
      socket.io.off('reconnect_attempt')
      socket.disconnect()
      socketRef.current = null
    }
  }, [session, loadConversations])

  useEffect(() => {
    if (!selectedId) return undefined
    let cancelled = false
    void apiRequest(`/conversations/${encodeURIComponent(selectedId)}/messages`)
      .then((data) => {
        if (cancelled) return
        const restored = (data.messages || []).map((message) => ({ ...message, pending: false }))
        restored.forEach((message) => seenRef.current.add(message.id))
        setMessages(restored)
        setSelectedName(data.displayName || 'Visitor')
        setSelectedOnline(Boolean(data.online))
        setConversations((previous) =>
          previous.map((conversation) =>
            conversation.visitorId === selectedId ? { ...conversation, unread: 0 } : conversation
          )
        )
      })
      .catch(() => {
        if (!cancelled) setError('Could not load this conversation.')
      })
    return () => {
      cancelled = true
    }
  }, [selectedId])

  useEffect(() => {
    if (!selectedId) return
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, selectedId])

  const handleLogin = useCallback(
    async (event) => {
      event.preventDefault()
      setBusy(true)
      setLoginError('')
      try {
        const data = await apiRequest('/login', {
          method: 'POST',
          body: JSON.stringify(credentials)
        })
        setSession({ username: data.username, csrf: data.csrf })
        setPhase('inbox')
      } catch (loginFailure) {
        setLoginError(loginFailure.message || 'Sign in failed.')
      } finally {
        setBusy(false)
      }
    },
    [credentials]
  )

  const handleLogout = useCallback(async () => {
    try {
      await apiRequest('/logout', {
        method: 'POST',
        headers: { 'X-CSRF-Token': sessionRef.current?.csrf || '' }
      })
    } catch {
      // Clear local state regardless so the dashboard is never left open.
    }
    socketRef.current?.disconnect()
    socketRef.current = null
    setSession(null)
    setConversations([])
    setMessages([])
    setSelectedId(null)
    setPhase('login')
  }, [])

  const handleDraftChange = useCallback((event) => {
    setDraft(event.target.value.slice(0, 2000))
    const currentSession = sessionRef.current
    const currentVisitor = selectedRef.current
    const now = Date.now()
    if (currentSession && currentVisitor && now - lastTypingSentRef.current > 1200) {
      lastTypingSentRef.current = now
      socketRef.current?.emit('admin:typing', { visitorId: currentVisitor, isTyping: true })
    }
    clearTimeout(typingTimerRef.current)
    typingTimerRef.current = setTimeout(() => {
      if (currentVisitor) socketRef.current?.emit('admin:typing', { visitorId: currentVisitor, isTyping: false })
    }, 1500)
  }, [])

  const sendReply = useCallback(
    async (event) => {
      event.preventDefault()
      const text = draft.trim()
      if (!text || !selectedId || sending) return
      setDraft('')
      setError('')
      setSending(true)
      const clientId = uniqueId()
      const optimistic = { clientId, sender: 'admin', text, createdAt: Date.now(), pending: true }
      seenRef.current.add(clientId)
      setMessages((previous) => [...previous, optimistic])

      try {
        const data = await apiRequest(`/conversations/${encodeURIComponent(selectedId)}/replies`, {
          method: 'POST',
          headers: { 'X-CSRF-Token': sessionRef.current?.csrf || '' },
          body: JSON.stringify({ text, clientId })
        })
        if (data.message) {
          setMessages((previous) => [
            ...previous.filter((item) => item.clientId !== clientId),
            { ...data.message, pending: false }
          ])
        }
        setConversations((previous) =>
          previous.map((conversation) =>
            conversation.visitorId === selectedId
              ? { ...conversation, preview: text, lastMessageAt: Date.now(), unread: 0 }
              : conversation
          )
        )
      } catch (replyError) {
        setMessages((previous) => previous.filter((item) => item.clientId !== clientId))
        setError(replyError.message || 'Reply could not be sent.')
      } finally {
        setSending(false)
      }
    },
    [draft, selectedId, sending]
  )

  const deleteMessage = useCallback(
    async (message) => {
      if (!message?.id || !selectedId || deletingId) return
      const index = messages.findIndex((item) => item.id === message.id)
      setDeletingId(message.id)
      setError('')
      setMessages((previous) => previous.filter((item) => item.id !== message.id))

      try {
        await apiRequest(`/conversations/${encodeURIComponent(selectedId)}/messages/${encodeURIComponent(message.id)}`, {
          method: 'DELETE',
          headers: { 'X-CSRF-Token': sessionRef.current?.csrf || '' }
        })
        seenRef.current.delete(message.id)
        const remaining = messages.filter((item) => item.id !== message.id)
        const last = remaining[remaining.length - 1]
        setConversations((previous) =>
          previous.map((conversation) =>
            conversation.visitorId === selectedId
              ? {
                  ...conversation,
                  preview: last?.text || '',
                  lastMessageAt: last?.createdAt || conversation.lastMessageAt
                }
              : conversation
          )
        )
      } catch (deleteError) {
        setMessages((previous) => {
          const next = previous.slice()
          next.splice(Math.max(0, index), 0, message)
          return next
        })
        setError(deleteError.message || 'Message could not be deleted.')
      } finally {
        setDeletingId('')
      }
    },
    [deletingId, messages, selectedId]
  )

  const handleDeleteConversation = useCallback(async () => {
    if (!selectedId || deletingConversation) return
    const conversation = conversations.find((item) => item.visitorId === selectedId)
    const name = conversation?.displayName || 'this visitor'
    if (!window.confirm(`Delete the entire conversation with ${name}? This cannot be undone.`)) return

    setDeletingConversation(true)
    setError('')
    setConversations((previous) => previous.filter((item) => item.visitorId !== selectedId))
    setSelectedId(null)
    setMessages([])
    try {
      await apiRequest(`/conversations/${encodeURIComponent(selectedId)}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': sessionRef.current?.csrf || '' }
      })
      messages.forEach((item) => seenRef.current.delete(item.id))
    } catch (deleteError) {
      if (conversation) setConversations((previous) => [conversation, ...previous])
      setError(deleteError.message || 'Conversation could not be deleted.')
    } finally {
      setDeletingConversation(false)
    }
  }, [conversations, deletingConversation, messages, selectedId])

  const filteredConversations = conversations.filter((conversation) => {
    const query = search.trim().toLowerCase()
    if (!query) return true
    return `${conversation.displayName} ${conversation.preview}`.toLowerCase().includes(query)
  })

  const adminOrigin = (() => {
    try {
      return new URL(adminChatUrl()).origin
    } catch {
      return ''
    }
  })()
  const otherOrigin = typeof window !== 'undefined' && adminOrigin && window.location.origin !== adminOrigin

  if (phase === 'checking') {
    const Root = embedded ? 'div' : 'main'
    return (
      <Root
        className={
          embedded
            ? 'py-16 text-center'
            : 'mx-auto flex min-h-screen max-w-5xl items-center justify-center px-6'
        }
      >
        <p className="text-muted text-sm">Checking your session…</p>
      </Root>
    )
  }

  if (phase === 'login' || !session) {
    const Root = embedded ? 'div' : 'main'
    return (
      <Root
        className={
          embedded
            ? 'flex justify-center'
            : 'mx-auto flex min-h-screen max-w-5xl items-center justify-center px-6 py-16'
        }
      >
        <section className="card w-full max-w-md px-6 py-8 sm:px-8">
          <h1 className="text-2xl font-bold">Private chat</h1>
          <p className="text-muted mt-2 text-sm">Sign in to open the owner inbox.</p>
          <form onSubmit={handleLogin} className="mt-6 grid gap-4" autoComplete="on">
            <div>
              <label htmlFor="chat-admin-username" className="label-eyebrow text-label text-xs">
                Username
              </label>
              <input
                id="chat-admin-username"
                className="input mt-2"
                value={credentials.username}
                onChange={(event) => setCredentials((prev) => ({ ...prev, username: event.target.value }))}
                autoComplete="username"
                required
              />
            </div>
            <div>
              <label htmlFor="chat-admin-password" className="label-eyebrow text-label text-xs">
                Password
              </label>
              <input
                id="chat-admin-password"
                type="password"
                className="input mt-2"
                value={credentials.password}
                onChange={(event) => setCredentials((prev) => ({ ...prev, password: event.target.value }))}
                autoComplete="current-password"
                required
              />
            </div>
            {loginError && (
              <p className="text-xs text-red-500" role="alert">
                {loginError}
              </p>
            )}
            <button type="submit" className="btn-primary justify-self-start" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          {otherOrigin && (
            <p className="text-faint mt-6 text-xs">
              Having trouble signing in from here?{' '}
              <a href={adminChatUrl()} className="link-brand font-semibold">
                Open the dedicated admin page →
              </a>
            </p>
          )}
        </section>
      </Root>
    )
  }

  const Root = embedded ? 'div' : 'main'

  return (
    <Root
      className={
        embedded
          ? 'flex min-h-0 grow flex-col'
          : 'mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-8 sm:px-6'
      }
    >
      <header className={cn('mb-5 flex flex-wrap items-center justify-between gap-3', embedded && 'mb-3')}>
        {embedded ? (
          <p className="text-muted ml-auto flex items-center gap-2 rounded-full bg-base-200 px-3 py-1 text-[0.7rem] font-semibold">
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                status === 'online' ? 'bg-emerald-500' : status === 'connecting' ? 'animate-pulse bg-amber-500' : 'bg-base-content/30'
              )}
              aria-hidden="true"
            />
            {status === 'online' ? 'Live' : status === 'connecting' ? 'Reconnecting…' : 'Offline'}
          </p>
        ) : (
          <div>
            <h1 className="text-2xl font-bold">Chat inbox</h1>
            <p className="text-muted mt-1 text-xs">
              Signed in as {session.username} ·{' '}
              {status === 'online' ? 'Live' : status === 'connecting' ? 'Reconnecting…' : 'Offline'}
            </p>
          </div>
        )}
        {!embedded && (
          <button
            type="button"
            onClick={handleLogout}
            className="btn-primary bg-none bg-[var(--base-200)] text-base-content shadow-none"
          >
            <FaSignOutAlt size={14} /> <span className="ml-2">Log out</span>
          </button>
        )}
      </header>

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2 text-xs text-red-500" role="alert">
          {error}
        </div>
      )}

      <div className="card grid min-h-[24rem] flex-1 grid-cols-1 overflow-hidden md:grid-cols-[20rem_1fr]">
        <aside
          className={cn(
            'flex min-h-0 flex-col border-base-200 md:border-r',
            selectedId ? 'hidden md:flex' : 'flex'
          )}
          aria-label="Conversations"
        >
          <div className="border-b border-base-200 p-3">
            <div className="relative">
              <FaSearch className="text-faint absolute top-1/2 left-3 -translate-y-1/2" size={13} aria-hidden="true" />
              <input
                className="input pl-9 text-xs"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search conversations"
                aria-label="Search conversations"
              />
            </div>
          </div>
          <div className="min-h-0 grow overflow-y-auto">
            {filteredConversations.length === 0 && (
              <p className="text-muted px-4 py-8 text-center text-xs">
                {conversations.length === 0 ? 'No visitor messages yet.' : 'No conversations match your search.'}
              </p>
            )}
            {filteredConversations.map((conversation) => (
              <button
                key={conversation.visitorId}
                type="button"
                onClick={() => {
                  setSelectedId(conversation.visitorId)
                  setTyping(false)
                }}
                className={cn(
                  'flex w-full items-start gap-3 border-b border-base-200 px-4 py-3 text-left transition-colors hover:bg-base-200',
                  selectedId === conversation.visitorId && 'bg-base-200',
                  conversation.unread > 0 && 'border-l-2 border-l-brand-start'
                )}
              >
                <span className="min-w-0 grow">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{conversation.displayName}</span>
                    {conversation.online && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" title="Online" aria-label="Online" />
                    )}
                  </span>
                  <span className="text-muted mt-1 block truncate text-xs">{conversation.preview || 'No messages'}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <time className="text-faint text-[0.65rem]" dateTime={new Date(conversation.lastMessageAt).toISOString()}>
                    {formatConversationTime(conversation.lastMessageAt)}
                  </time>
                  {conversation.unread > 0 && (
                    <span className="rounded-full bg-brand-start px-1.5 py-0.5 text-[0.65rem] font-bold text-white">
                      {conversation.unread}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section
          className={cn('min-h-0 flex-col', selectedId ? 'flex' : 'hidden md:flex')}
          aria-label="Conversation"
        >
          {!selectedId ? (
            <div className="text-muted m-auto px-6 text-center text-sm">
              Choose a conversation to read and reply.
            </div>
          ) : (
            <>
              <header className="flex items-center gap-3 border-b border-base-200 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded-full p-1.5 text-muted hover:text-base-content md:hidden"
                  aria-label="Back to conversations"
                >
                  <FaArrowLeft size={15} />
                </button>
                <div>
                  <h2 className="text-sm font-semibold">{selectedName}</h2>
                  <p className="text-muted text-[0.7rem]">{selectedOnline ? 'Online now' : 'Offline'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteConversation()}
                  disabled={deletingConversation}
                  className="text-muted ml-auto rounded p-1.5 transition-colors hover:text-red-500 focus-visible:outline-2 focus-visible:outline-brand-start disabled:cursor-not-allowed disabled:opacity-60"
                  title="Delete conversation"
                  aria-label="Delete conversation"
                >
                  <FaTrash size={15} />
                </button>
              </header>
              <div className="flex min-h-0 grow flex-col gap-3 overflow-y-auto px-4 py-4" aria-live="polite">
                {messages.map((message) => (
                  <div
                    key={message.clientId || message.id}
                    className={cn(
                      'group flex max-w-[85%] flex-col gap-1 text-sm',
                      message.sender === 'admin' ? 'self-end items-end' : 'self-start'
                    )}
                  >
                    <div
                      className={cn(
                        'rounded-2xl px-3 py-2 leading-snug break-words',
                        message.sender === 'admin'
                          ? 'bg-[linear-gradient(to_bottom_right,var(--brand-start),var(--brand-end))] text-white'
                          : 'bg-base-200 text-base-content',
                        message.pending && 'opacity-60'
                      )}
                    >
                      {message.text}
                    </div>
                    <div className="flex items-center gap-2">
                      <time className="text-faint text-[0.65rem]" dateTime={new Date(message.createdAt).toISOString()}>
                        {formatTime(message.createdAt)}
                        {message.pending ? ' · sending…' : ''}
                      </time>
                      {message.id && !message.pending && (
                        <button
                          type="button"
                          onClick={() => void deleteMessage(message)}
                          disabled={deletingId === message.id}
                          className="text-faint rounded p-1 opacity-0 transition-opacity hover:text-red-500 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-brand-start group-hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-60"
                          title="Delete message"
                          aria-label="Delete message"
                        >
                          <FaTrash size={11} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {typing && (
                  <p className="text-muted text-xs" role="status">
                    Visitor is typing<span className="animate-pulse">…</span>
                  </p>
                )}
                <div ref={endRef} />
              </div>
              <form onSubmit={sendReply} className="border-t border-base-200 p-3">
                <div className="flex items-center gap-2">
                  <input
                    className="input text-sm"
                    value={draft}
                    onChange={handleDraftChange}
                    placeholder="Write a reply…"
                    maxLength={2000}
                    aria-label="Reply"
                  />
                  <button type="submit" className="btn-primary shrink-0 px-3" disabled={!draft.trim() || sending}>
                    <FaPaperPlane size={15} />
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </Root>
  )
}
