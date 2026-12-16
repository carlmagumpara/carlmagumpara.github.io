/**
 * The Vercel app serves live /api/* serverless functions. Set
 * VITE_VERCEL_API_ORIGIN at build time to point cross-origin fetches at it (the
 * deploy workflow does this for the GitHub Pages site). When unset, calls stay
 * same-origin, which works for `vite dev` and the Vercel deployment.
 */
export function apiUrl(path: '/api/github' | '/api/spotify' | '/api/visitors' | '/api/hearts' | '/api/analytics'): string {
  const origin = import.meta.env.VITE_VERCEL_API_ORIGIN
  if (typeof window !== 'undefined' && origin) {
    return `${origin.replace(/\/$/, '')}${path}`
  }
  return path
}

/**
 * GitHub profile endpoint. Prefer the standalone Cloudflare Worker set via
 * VITE_GITHUB_API_URL; otherwise fall back to the same-origin `/api/github`
 * middleware (`vite dev`) or the build-time snapshot on GitHub Pages.
 */
export function githubUrl(): string {
  const configured = import.meta.env.VITE_GITHUB_API_URL
  if (configured) return configured
  return apiUrl('/api/github')
}

/**
 * Spotify status endpoint. Prefer the standalone Cloudflare Worker set via
 * VITE_SPOTIFY_API_URL; otherwise fall back to the same origin, which is the
 * `vite dev` plugin locally and the build-time snapshot on GitHub Pages.
 */
export function spotifyUrl(): string {
  const configured = import.meta.env.VITE_SPOTIFY_API_URL
  if (configured) return configured
  return apiUrl('/api/spotify')
}

// Chat URLs live in a small JS helper so the same values are shared by the
// visitor widget and the admin inbox. See lib/chat-config.js and .env.example.
export { chatApiUrl, chatSocketOrigin, adminChatUrl } from './chat-config'

/**
 * WebSocket endpoint for live cursors. Set VITE_CURSOR_WS_URL at build time to
 * the socket host (e.g. wss://example.com/api/cursor); the deploy workflow does
 * this for the GitHub Pages site. When unset, connect to the current origin,
 * which is where `vite dev` and the Vercel deployment serve the cursor hub.
 */
export function cursorUrl(): string {
  if (typeof window === 'undefined') return ''

  const configured = import.meta.env.VITE_CURSOR_WS_URL
  if (configured) return configured

  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
  return `${protocol}://${window.location.host}/api/cursor`
}
