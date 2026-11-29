import { getSpotifyStatus } from '../lib/spotify.mjs'

// The browser polls every 3s and each visitor reaches this endpoint separately.
// Share one upstream request across visitors for a few seconds so the queue
// lookup doesn't multiply Spotify API calls.
const CACHE_TTL_MS = 5_000
let cached = null
let inFlight = null

async function readStatus() {
  if (cached && cached.expiresAt > Date.now()) return cached.value

  if (!inFlight) {
    inFlight = getSpotifyStatus()
      .then((value) => {
        cached = { value, expiresAt: Date.now() + CACHE_TTL_MS }
        return value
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
    const status = await readStatus()
    response.status(200).json(status)
  } catch (error) {
    console.error('[spotify] API error:', error)
    response.status(503).json({ error: 'Spotify data is unavailable' })
  }
}
