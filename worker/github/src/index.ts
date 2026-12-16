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

function parseCount(html: string, tab: 'followers' | 'following'): number | null {
  const match = html.match(
    new RegExp(`tab=${tab}"[^>]*>[\\s\\S]*?<span[^>]*>\\s*([\\d,]+)\\s*<\\/span>\\s*${tab}`, 'i')
  )
  if (!match) return null
  const value = Number(match[1].replace(/,/g, ''))
  return Number.isFinite(value) ? value : null
}

function parsePublicRepos(html: string): number {
  const match = html.match(
    /data-tab-item="repositories"[\s\S]*?class="Counter">\s*([\d,]+)\s*<\/span>/i
  )
  if (!match) return 0
  const value = Number(match[1].replace(/,/g, ''))
  return Number.isFinite(value) ? value : 0
}

// Fallback for when the unauthenticated GitHub API is rate-limited on
// Cloudflare's shared egress IPs. The public profile page exposes the same
// follower/following/repository counts.
async function getProfileFromHtml(username: string): Promise<GithubProfile> {
  const response = await fetch(`https://github.com/${encodeURIComponent(username)}`, {
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent': 'portfolio-v2'
    }
  })

  if (!response.ok) {
    throw new Error(`GitHub profile page request failed (${response.status})`)
  }

  const html = await response.text()
  const followers = parseCount(html, 'followers')
  const following = parseCount(html, 'following')

  if (followers === null || following === null) {
    throw new Error('Could not parse GitHub profile counts')
  }

  return {
    username,
    followers,
    following,
    publicRepos: parsePublicRepos(html),
    url: `https://github.com/${username}`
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

  try {
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
      headers: getHeaders(env.GITHUB_TOKEN)
    })

    if (!response.ok) {
      throw new Error(`GitHub request failed (${response.status}): ${await response.text()}`)
    }

    cachedProfile = normalizeProfile(await response.json())
  } catch (apiError) {
    console.warn('[github] GitHub API unavailable, falling back to profile HTML:', apiError)
    cachedProfile = await getProfileFromHtml(username)
  }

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
