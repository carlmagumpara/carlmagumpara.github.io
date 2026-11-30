import { createSpotifyHandler } from 'spotify-now-playing-banner/server'
import { loadSpotifyEnv } from '../lib/spotify.mjs'

// Vercel injects these at runtime; load .env files for local invocations too.
loadSpotifyEnv()

const credentials = {
  clientId: process.env.SPOTIFY_CLIENT_ID,
  clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
  refreshToken: process.env.SPOTIFY_REFRESH_TOKEN
}

const hasCredentials = Boolean(
  credentials.clientId && credentials.clientSecret && credentials.refreshToken
)

const handler = hasCredentials ? createSpotifyHandler(credentials) : null

export default async function spotifyEndpoint(request, response) {
  // Without credentials the banner keeps showing its committed snapshot.
  if (!handler) {
    response.statusCode = 200
    response.setHeader('Content-Type', 'application/json; charset=utf-8')
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Access-Control-Allow-Origin', '*')
    response.end('null')
    return
  }

  await handler(request, response)
}
