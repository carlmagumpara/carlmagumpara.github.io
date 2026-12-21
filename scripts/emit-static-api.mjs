import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildProfileJson } from '../lib/profile-json.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const apiDir = path.join(root, 'dist', 'client', 'api')

async function readJson(relativePath) {
  return JSON.parse(await readFile(path.join(root, relativePath), 'utf8'))
}

const [lastPlayed, github, config] = await Promise.all([
  readJson('data/last-played.json'),
  readJson('data/github.json'),
  readJson('config.json')
])

await mkdir(apiDir, { recursive: true })

// Public profile document, the file the homepage terminal's `curl` points at.
await writeFile(
  path.join(root, 'dist', 'client', 'carl.json'),
  `${JSON.stringify(buildProfileJson(config), null, 2)}\n`
)

// Static mirrors of the Vercel serverless endpoints. GitHub Pages has no
// server runtime, so these are build-time snapshots of the same data.
await writeFile(
  path.join(apiDir, 'spotify'),
  `${JSON.stringify({ ...lastPlayed, playing: false }, null, 2)}\n`
)
await writeFile(
  path.join(apiDir, 'github'),
  `${JSON.stringify(github, null, 2)}\n`
)

console.log('[static-api] Wrote dist/client/carl.json and dist/client/api/{spotify,github}')
