import { getSpotifyStatus } from '../lib/spotify.mjs'

// The browser polls every 3s and each visitor reaches this endpoint separately.
// Share one upstream request across visitors for a few seconds so the queue
// lookup doesn't multiply Spotify API calls.
const CACHE_TTL_MS = 5_000
let cached = null
let inFlight = null

async function readStatus() {
  const now = Date.now()
  if (cached && cached.expiresAt > now) {
    // Tell the client how old this snapshot is so it can offset its progress
    // anchor instead of treating cached progress_ms as fresh.
    return { status: cached.value, ageMs: Math.max(0, now - cached.fetchedAt) }
  }

  if (!inFlight) {
    inFlight = getSpotifyStatus()
      .then((value) => {
        const fetchedAt = Date.now()
        cached = { value, fetchedAt, expiresAt: fetchedAt + CACHE_TTL_MS }
        return { status: value, ageMs: 0 }
      })
      .finally(() => {
        inFlight = null
      })
  }

  return inFlight
}

export default async function handler(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.status(405).json({ error: 'Method not allowed' })
    return
  }

  // Allow the GitHub Pages site to read this public data cross-origin.
  response.setHeader('Access-Control-Allow-Origin', '*')

  // Always give the browser fresh data when the page is refreshed.
  response.setHeader('Cache-Control', 'private, no-store')

  try {
    const { status, ageMs } = await readStatus()
    if (!status) {
      response.status(200).json(status)
      return
    }
    response.status(200).json({ ...status, ageMs })
  } catch (error) {
    console.error('[spotify] API error:', error)
    response.status(503).json({ error: 'Spotify data is unavailable' })
  }
}
