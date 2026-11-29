export type SpotifyNextTrack = {
  track: string
  artist: string
  album: string
  image: string
  url: string
}

export type SpotifyStatus = {
  playing: boolean
  track: string
  artist: string
  album: string
  image: string
  url: string
  playedAt: string | null
  progressMs?: number | null
  durationMs?: number | null
  next?: SpotifyNextTrack | null
}

export function loadSpotifyEnv(): void
export function hasSpotifyCredentials(): boolean
export function getSpotifyStatus(): Promise<SpotifyStatus | null>
export function onSpotifyTokenRotated(handler: (token: string) => void | Promise<void>): void
