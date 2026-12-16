const CACHE_TTL_MS = 5 * 60 * 1000

interface Env {
  GITHUB_USERNAME: string
  GITHUB_TOKEN?: string
}

type GithubProfile = {
  username: string
  followers: number
  following: number
  publicRepos: number
  url: string
}

let cachedProfile: GithubProfile | null = null
let cachedAt = 0

function getHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'portfolio-v2'
  }

  // Optional: a token raises the rate limit from 60 to 5,000 requests/hour.
  if (token) headers.Authorization = `Bearer ${token}`

  return headers
}

export function normalizeProfile(data: {
  login: string
  followers: number
  following: number
  public_repos: number
  html_url: string
}): GithubProfile {
  return {
    username: data.login,
    followers: data.followers,
    following: data.following,
    publicRepos: data.public_repos,
    url: data.html_url
  }
}

async function getGithubProfile(env: Env): Promise<GithubProfile> {
  if (cachedProfile && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedProfile
  }

  const username = env.GITHUB_USERNAME
  if (!username) {
    throw new Error('GITHUB_USERNAME is not configured')
  }

  const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
    headers: getHeaders(env.GITHUB_TOKEN)
  })

  if (!response.ok) {
    throw new Error(`GitHub request failed (${response.status}): ${await response.text()}`)
  }

  cachedProfile = normalizeProfile(await response.json())
  cachedAt = Date.now()
  return cachedProfile
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const corsHeaders = { 'Access-Control-Allow-Origin': '*' }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    try {
      const profile = await getGithubProfile(env)
      return new Response(request.method === 'HEAD' ? null : JSON.stringify(profile), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=300, s-maxage=300'
        }
      })
    } catch (error) {
      console.error('[github] Worker error:', error)
      return new Response(JSON.stringify({ error: 'GitHub data is unavailable' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }
  }
}
