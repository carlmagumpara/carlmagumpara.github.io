import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import vike from 'vike/plugin'
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite'
import { createSpotifyHandler } from 'spotify-now-playing-banner/server'
import { getGithubProfile } from './lib/github.mjs'
import { createCursorHub } from './lib/cursor-hub.mjs'
import { createVisitorsHandler } from './lib/visitors.mjs'
import { createHeartsHandler } from './lib/hearts.mjs'
import { createAnalyticsHandler } from './lib/analytics.mjs'
import { createChatServer } from './lib/chat-server.mjs'

// Vercel serves /api/spotify in production; this mirrors it for `vite dev`
// with the same handler, so credentials never reach the client bundle.
function spotifyApiDev(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), '')
  const clientId = env.SPOTIFY_CLIENT_ID || process.env.SPOTIFY_CLIENT_ID
  const clientSecret = env.SPOTIFY_CLIENT_SECRET || process.env.SPOTIFY_CLIENT_SECRET
  const refreshToken = env.SPOTIFY_REFRESH_TOKEN || process.env.SPOTIFY_REFRESH_TOKEN
  const credentials = clientId && clientSecret && refreshToken
    ? { clientId, clientSecret, refreshToken }
    : null
  const handler = credentials ? createSpotifyHandler(credentials) : null

  return {
    name: 'spotify-api-dev',
    configureServer(server: ViteDevServer) {
      server.middlewares.use('/api/spotify', (request, response) => {
        if (!handler) {
          response.statusCode = 200
          response.setHeader('Content-Type', 'application/json')
          response.end('null')
          return
        }
        void handler(request, response)
      })
    }
  }
}

// Cloudflare Worker serves /api/github in production; this mirrors it for `vite dev`.
function githubApiDev() {
  return {
    name: 'github-api-dev',
    configureServer(server: ViteDevServer) {
      server.middlewares.use('/api/github', async (_request, response) => {
        response.setHeader('Content-Type', 'application/json')
        response.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300')

        try {
          response.end(JSON.stringify(await getGithubProfile()))
        } catch (error) {
          response.statusCode = 503
          response.end(JSON.stringify({ error: error instanceof Error ? error.message : 'GitHub unavailable' }))
        }
      })
    }
  }
}

// Vercel serves /api/visitors in production; this mirrors it for `vite dev`.
// The handler falls back to in-memory counts when no Upstash vars are set.
function visitorsApiDev(): Plugin {
  return {
    name: 'visitors-api-dev',
    configureServer(server: ViteDevServer) {
      const handler = createVisitorsHandler()
      server.middlewares.use('/api/visitors', (request, response) => {
        void handler(request, response)
      })
    }
  }
}

// Vercel serves /api/hearts in production; this mirrors it for `vite dev`.
// Falls back to in-memory counts when Upstash credentials are absent.
function heartsApiDev(): Plugin {
  return {
    name: 'hearts-api-dev',
    configureServer(server: ViteDevServer) {
      const handler = createHeartsHandler()
      server.middlewares.use('/api/hearts', (request, response) => {
        void handler(request, response)
      })
    }
  }
}

// Vercel serves /api/analytics in production; this mirrors it for `vite dev`.
// Falls back to in-memory aggregates when Upstash credentials are absent.
function analyticsApiDev(): Plugin {
  return {
    name: 'analytics-api-dev',
    configureServer(server: ViteDevServer) {
      const handler = createAnalyticsHandler()
      server.middlewares.use('/api/analytics', (request, response) => {
        void handler(request, response)
      })
    }
  }
}

// WebSockets need a real HTTP server. `vite dev` provides one, so attach the
// same cursor hub used by api/cursor.mjs at /api/cursor. Only upgrades for that
// path are claimed; Vite's own HMR upgrades are left untouched.
function cursorWsDev(): Plugin {
  return {
    name: 'cursor-ws-dev',
    configureServer(server: ViteDevServer) {
      const httpServer = server.httpServer
      if (!httpServer) return

      const hub = createCursorHub()
      httpServer.on('upgrade', (request, socket, head) => {
        hub.handleUpgrade(request, socket, head)
      })
      httpServer.on('close', () => hub.close())
    }
  }
}

// The chat REST API and Socket.IO server are shared with api/chat.mjs. Attaching
// Socket.IO to Vite's HTTP server only claims upgrades on /api/chat/socket, so
// Vite HMR and the cursor hub keep working.
function chatApiDev(): Plugin {
  return {
    name: 'chat-api-dev',
    configureServer(server: ViteDevServer) {
      const httpServer = server.httpServer
      const chat = createChatServer(httpServer ? { server: httpServer } : {})
      server.middlewares.use('/api/chat', (request, response) => {
        void chat.handler(request, response)
      })
      httpServer?.on('close', () => chat.close())
    }
  }
}

export default defineConfig(({ mode }) => ({
  // This repo is the user site (carlmagumpara.github.io), so Pages serves it at
  // the domain root. Keep absolute asset URLs pointing at "/" in production.
  base: '/',
  plugins: [
    react(),
    tailwindcss(),
    vike(),
    spotifyApiDev(mode),
    githubApiDev(),
    visitorsApiDev(),
    heartsApiDev(),
    analyticsApiDev(),
    cursorWsDev(),
    chatApiDev()
  ]
}))
