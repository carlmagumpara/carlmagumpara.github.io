import { useCallback, useEffect, useRef, useState } from 'react'
import { usePageContext } from 'vike-react/usePageContext'
import { FaCommentDots, FaPaperPlane, FaTimes } from 'react-icons/fa'
import { cn } from '../lib/cn'
import {
  apiRequest,
  createChatSocket,
  getDisplayName,
  getVisitorIdentity,
  setDisplayName,
  socketStatus,
  uniqueId
} from '../lib/chat-client'

const TYPING_DELAY_MS = 1200
const TYPING_VISIBLE_MS = 3000

function formatTime(timestamp) {
  try {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

/**
 * Visitor-facing chat. Mounted once in the global layout, so it is available on
 * every public page without ever navigating to the private /dashboard.
 */
export function ChatWidget() {
  const pageContext = usePageContext()
  const pathname = pageContext?.urlPathname || ''
  const hidden = pathname === '/dashboard' || pathname.startsWith('/dashboard/')

  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('offline')
  const [ownerOnline, setOwnerOnline] = useState(false)
  const [presenceKnown, setPresenceKnown] = useState(false)
  const [typing, setTyping] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const socketRef = useRef(null)
  const identityRef = useRef(null)
  const seenRef = useRef(new Set())
  const endRef = useRef(null)
  const inputRef = useRef(null)
  const typingTimerRef = useRef(null)
  const nameTimerRef = useRef(null)
  const lastTypingSentRef = useRef(0)

  useEffect(() => {
    if (hidden) return undefined
    const identity = getVisitorIdentity()
    identityRef.current = identity
    setDisplayName(getDisplayName())

    let cancelled = false
    let typingHideTimer

    void apiRequest('/visitor', {
      method: 'POST',
      body: JSON.stringify({ ...identity, displayName: getDisplayName() })
    })
      .then(() =>
        apiRequest('/history', {
          method: 'POST',
          body: JSON.stringify(identity)
        })
      )
      .then((data) => {
        if (cancelled || !Array.isArray(data.messages)) return
        const restored = data.messages.map((message) => ({ ...message, pending: false }))
        restored.forEach((message) => seenRef.current.add(message.id))
        setMessages(restored)
      })
      .catch(() => {
        if (!cancelled) setError('Could not load your conversation. It will retry when you send a message.')
      })

    void apiRequest('/presence')
      .then((data) => {
        if (cancelled) return
        setOwnerOnline(Boolean(data.online))
        setPresenceKnown(true)
      })
      .catch(() => {})

    const socket = createChatSocket()
    socketRef.current = socket

    function join() {
      setStatus('online')
      setError('')
      socket.emit(
        'visitor:join',
        { ...identityRef.current, displayName: getDisplayName() },
        (result) => {
          if (cancelled || !result) return
          if (!result.ok) {
            setError(result.error || 'Could not start the conversation.')
            return
          }
          if (Array.isArray(result.messages)) {
            const restored = result.messages.map((message) => ({ ...message, pending: false }))
            restored.forEach((message) => seenRef.current.add(message.id))
            setMessages((previous) => {
              const known = new Set(previous.map((item) => item.id))
              return [...previous, ...restored.filter((item) => !known.has(item.id))]
            })
          }
        }
      )
    }

    function upsertMessage(incoming) {
      if (!incoming || !incoming.id) return
      if (seenRef.current.has(incoming.id)) return
      seenRef.current.add(incoming.id)
      setMessages((previous) => {
        const index = previous.findIndex((item) => item.clientId && item.clientId === incoming.clientId)
        if (index !== -1) {
          const next = previous.slice()
          next[index] = { ...incoming, pending: false }
          return next
        }
        return [...previous, { ...incoming, pending: false }]
      })
    }

    socket.on('connect', join)
    socket.on('reconnect', join)
    socket.on('disconnect', () => setStatus('offline'))
    socket.on('connect_error', () => setStatus('offline'))
    socket.io.on('reconnect_attempt', () => setStatus('connecting'))

    socket.on('presence:owner', (event) => {
      setOwnerOnline(Boolean(event?.online))
      setPresenceKnown(true)
    })

    socket.on('message:new', (event) => {
      if (event?.visitorId !== identity.visitorId) return
      upsertMessage(event.message)
    })

    socket.on('message:deleted', (event) => {
      if (event?.visitorId !== identity.visitorId || !event?.messageId) return
      seenRef.current.delete(event.messageId)
      setMessages((previous) => previous.filter((item) => item.id !== event.messageId))
    })

    socket.on('conversation:deleted', (event) => {
      if (event?.visitorId !== identity.visitorId) return
      seenRef.current.clear()
      setMessages([])
    })

    socket.on('typing:admin', (event) => {
      if (!event?.isTyping) {
        setTyping(false)
        return
      }
      setTyping(true)
      clearTimeout(typingHideTimer)
      typingHideTimer = setTimeout(() => setTyping(false), TYPING_VISIBLE_MS)
    })

    socket.on('error', (event) => {
      setError(event?.message || 'Something went wrong. Please try again.')
    })

    return () => {
      cancelled = true
      clearTimeout(typingHideTimer)
      clearTimeout(typingTimerRef.current)
      socket.removeAllListeners()
      socket.io.off('reconnect_attempt')
      socket.disconnect()
      socketRef.current = null
    }
  }, [hidden])

  useEffect(() => {
    if (!open) return undefined
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    const timer = setTimeout(() => inputRef.current?.focus(), 60)
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useEffect(
    () => () => {
      clearTimeout(typingTimerRef.current)
      clearTimeout(nameTimerRef.current)
    },
    []
  )

  const handleNameChange = useCallback((event) => {
    const value = event.target.value.slice(0, 40)
    setName(value)
    setDisplayName(value)
    clearTimeout(nameTimerRef.current)
    nameTimerRef.current = setTimeout(() => {
      const identity = identityRef.current
      if (!identity) return
      void apiRequest('/visitor', {
        method: 'POST',
        body: JSON.stringify({ ...identity, displayName: value })
      }).catch(() => {})
    }, 300)
  }, [])

  const handleDraftChange = useCallback((event) => {
    setDraft(event.target.value.slice(0, 2000))
    const now = Date.now()
    if (now - lastTypingSentRef.current > TYPING_DELAY_MS) {
      lastTypingSentRef.current = now
      socketRef.current?.emit('visitor:typing', { isTyping: true })
    }
    clearTimeout(typingTimerRef.current)
    typingTimerRef.current = setTimeout(() => {
      socketRef.current?.emit('visitor:typing', { isTyping: false })
    }, TYPING_DELAY_MS + 300)
  }, [])

  const sendMessage = useCallback(
    async (event) => {
      event.preventDefault()
      const text = draft.trim()
      if (!text || !name.trim() || sending) return
      setDraft('')
      setError('')
      setSending(true)

      const clientId = uniqueId()
      const optimistic = { clientId, sender: 'visitor', text, createdAt: Date.now(), pending: true }
      seenRef.current.add(clientId)
      setMessages((previous) => [...previous, optimistic])

      const socket = socketRef.current
      if (socket?.connected) {
        socket.emit('message:send', { text, clientId }, (result) => {
          setSending(false)
          if (!result?.ok) {
            setMessages((previous) => previous.filter((item) => item.clientId !== clientId))
            setError(result?.error || 'Your message could not be sent.')
            return
          }
          if (result.message) {
            setMessages((previous) =>
              previous.map((item) => (item.clientId === clientId ? { ...result.message, pending: false } : item))
            )
          }
        })
      } else {
        socket?.connect()
        setSending(false)
        setMessages((previous) => previous.filter((item) => item.clientId !== clientId))
        setError('You are offline. Reconnecting — please try again in a moment.')
      }
    },
    [draft, name, sending]
  )

  const statusLabel =
    status === 'online' ? 'Connected' : status === 'connecting' ? 'Connecting…' : 'Offline — reconnecting'

  if (hidden) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="fixed right-4 bottom-4 z-[60] flex h-14 w-14 items-center justify-center rounded-full bg-[linear-gradient(to_bottom_right,var(--brand-start),var(--brand-end))] text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-start sm:right-6 sm:bottom-6"
        aria-label={open ? 'Close chat' : 'Open chat with the portfolio owner'}
        aria-expanded={open}
      >
        {open ? <FaTimes size={22} /> : <FaCommentDots size={22} />}
        <span
          className={cn(
            'absolute top-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white',
            presenceKnown && ownerOnline ? 'bg-emerald-500' : 'bg-zinc-400'
          )}
          aria-hidden="true"
        />
        <span className="sr-only">
          {presenceKnown ? (ownerOnline ? 'Owner is online' : 'Owner is offline') : 'Checking owner status'}
        </span>
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="Chat with the portfolio owner"
          className="card fixed inset-x-4 bottom-24 z-[60] flex h-[min(70vh,33rem)] flex-col overflow-hidden border border-base-200 bg-base-100 shadow-xl sm:inset-x-auto sm:right-6 sm:w-[23rem]"
        >
          <header className="flex items-center justify-between border-b border-base-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold">Chat with Carl</h2>
              <div className="mt-0.5 flex items-center gap-1.5 text-[0.7rem] text-muted">
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    presenceKnown && ownerOnline ? 'bg-emerald-500' : 'bg-zinc-400'
                  )}
                  aria-hidden="true"
                />
                <span>{presenceKnown ? (ownerOnline ? 'Online' : 'Offline') : 'Checking status…'}</span>
                <span aria-hidden="true">·</span>
                <span>{statusLabel}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full p-1.5 text-muted transition-colors hover:text-base-content focus-visible:outline-2 focus-visible:outline-brand-start"
              aria-label="Close chat"
            >
              <FaTimes size={16} />
            </button>
          </header>

          {error && (
            <div className="flex items-center justify-between gap-2 border-b border-red-500/20 bg-red-500/10 px-4 py-2 text-xs text-red-500" role="alert">
              <span>{error}</span>
              <button type="button" className="font-semibold underline" onClick={() => setError('')}>
                Dismiss
              </button>
            </div>
          )}

          <div className="flex grow flex-col gap-3 overflow-y-auto px-4 py-4" aria-live="polite" aria-relevant="additions">
            {messages.length === 0 && (
              <p className="text-muted m-auto text-center text-xs">
                Say hello! Messages are private and replies arrive here in real time.
              </p>
            )}
            {messages.map((message) => (
              <div
                key={message.clientId || message.id}
                className={cn(
                  'flex max-w-[85%] flex-col gap-1 text-sm',
                  message.sender === 'admin' ? 'self-start' : 'self-end items-end'
                )}
              >
                <div
                  className={cn(
                    'rounded-2xl px-3 py-2 leading-snug break-words',
                    message.sender === 'admin'
                      ? 'bg-base-200 text-base-content'
                      : 'bg-[linear-gradient(to_bottom_right,var(--brand-start),var(--brand-end))] text-white',
                    message.pending && 'opacity-60'
                  )}
                >
                  {message.text}
                </div>
                <time className="text-faint text-[0.65rem]" dateTime={new Date(message.createdAt).toISOString()}>
                  {formatTime(message.createdAt)}
                  {message.pending ? ' · sending…' : ''}
                </time>
              </div>
            ))}
            {typing && (
              <div className="text-muted self-start text-xs" role="status" aria-live="polite">
                Carl is typing<span className="animate-pulse">…</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={sendMessage} className="border-t border-base-200 px-3 py-3">
            <label htmlFor="chat-display-name" className="text-faint mb-1 block text-[0.65rem] font-semibold tracking-wide uppercase">
              Your name
            </label>
            <input
              id="chat-display-name"
              className="input mb-2 py-1.5 text-xs"
              value={name}
              onChange={handleNameChange}
              placeholder="How should I call you?"
              maxLength={40}
              autoComplete="nickname"
              required
            />
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                className="input py-2 text-sm"
                value={draft}
                onChange={handleDraftChange}
                placeholder={name.trim() ? 'Write a message…' : 'Enter your name first'}
                maxLength={2000}
                disabled={!name.trim() || sending}
                aria-label="Message"
              />
              <button
                type="submit"
                className="btn-primary shrink-0 px-3"
                disabled={!name.trim() || !draft.trim() || sending}
                aria-label="Send message"
              >
                <FaPaperPlane size={15} />
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  )
}
