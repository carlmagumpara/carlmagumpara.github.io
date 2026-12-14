import { createSpotifyHandler } from 'spotify-now-playing-banner/server'

// Cloudflare Worker that replaces the Vercel /api/spotify function. The
// package handler accepts a Web `Request`, sets permissive CORS headers, and
// caches a snapshot for a few seconds, so the browser contract is unchanged.
interface Env {
  SPOTIFY_CLIENT_ID: string
  SPOTIFY_CLIENT_SECRET: string
  SPOTIFY_REFRESH_TOKEN: string
}

export default {
  fetch(request: Request, env: Env) {
    const handler = createSpotifyHandler({
      clientId: env.SPOTIFY_CLIENT_ID,
      clientSecret: env.SPOTIFY_CLIENT_SECRET,
      refreshToken: env.SPOTIFY_REFRESH_TOKEN
    })

    return handler(request)
  }
}
