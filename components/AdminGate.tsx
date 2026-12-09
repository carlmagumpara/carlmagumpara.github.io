import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { apiRequest } from '../lib/chat-client'

type Session = { username: string; csrf: string }

/**
 * Gate private pages behind the chat admin session. The session cookie is
 * validated by the chat backend, so analytics and inbox share one login.
 */
export function AdminGate({
  children,
  actions
}: {
  children: ReactNode
  /** Extra controls shown only after sign-in, next to the log out button. */
  actions?: ReactNode
}) {
  const [phase, setPhase] = useState<'checking' | 'login' | 'ready'>('checking')
  const [session, setSession] = useState<Session | null>(null)
  const [credentials, setCredentials] = useState({ username: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    void apiRequest<{ authenticated: boolean; username?: string; csrf?: string }>('/session')
      .then((data) => {
        if (cancelled) return
        if (data.authenticated && data.username && data.csrf) {
          setSession({ username: data.username, csrf: data.csrf })
          setPhase('ready')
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

  const handleLogin = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      setBusy(true)
      setError('')
      try {
        const data = await apiRequest<{ username: string; csrf: string }>('/login', {
          method: 'POST',
          body: JSON.stringify(credentials)
        })
        setSession({ username: data.username, csrf: data.csrf })
        setPhase('ready')
      } catch (loginError) {
        setError(loginError instanceof Error ? loginError.message : 'Sign in failed.')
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
        headers: { 'X-CSRF-Token': session?.csrf || '' }
      })
    } catch {
      // Clear local state regardless so the dashboard is never left open.
    }
    setSession(null)
    setPhase('login')
  }, [session])

  if (phase === 'checking') {
    return <p className="text-muted py-16 text-center text-sm">Checking your session…</p>
  }

  if (phase === 'login') {
    return (
      <div className="flex justify-center py-8">
        <section className="card w-full max-w-md px-6 py-8 sm:px-8">
          <h2 className="text-2xl font-bold">Sign in</h2>
          <p className="text-muted mt-2 text-sm">This dashboard is private. Sign in with the owner account.</p>
          <form onSubmit={handleLogin} className="mt-6 grid gap-4" autoComplete="on">
            <div>
              <label htmlFor="admin-gate-username" className="label-eyebrow text-label text-xs">
                Username
              </label>
              <input
                id="admin-gate-username"
                className="input mt-2"
                value={credentials.username}
                onChange={(event) => setCredentials((prev) => ({ ...prev, username: event.target.value }))}
                autoComplete="username"
                required
              />
            </div>
            <div>
              <label htmlFor="admin-gate-password" className="label-eyebrow text-label text-xs">
                Password
              </label>
              <input
                id="admin-gate-password"
                type="password"
                className="input mt-2"
                value={credentials.password}
                onChange={(event) => setCredentials((prev) => ({ ...prev, password: event.target.value }))}
                autoComplete="current-password"
                required
              />
            </div>
            {error && (
              <p className="text-xs text-red-500" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn-primary justify-self-start" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </section>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <p className="text-muted">
          Signed in as <span className="font-semibold">{session?.username}</span>
        </p>
        <div className="flex items-center gap-4">
          {actions}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="link-brand font-semibold"
          >
            Log out
          </button>
        </div>
      </div>
      {children}
    </div>
  )
}
