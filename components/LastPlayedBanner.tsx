import { useEffect, useState } from 'react'
import lastPlayedData from '../data/last-played.json'
import { apiUrl } from '../lib/api'

type LastPlayed = {
  track: string
  artist: string
  album: string
  image: string
  url: string
  playedAt: string | null
}

type NextTrack = Pick<LastPlayed, 'track' | 'artist' | 'album' | 'image' | 'url'>

type SpotifyStatus = LastPlayed & {
  playing: boolean
  progressMs?: number | null
  durationMs?: number | null
  next?: NextTrack | null
  // Age of this snapshot on the server; used to keep progress in sync when
  // the API serves a briefly cached response.
  ageMs?: number
}

type ProgressAnchor = {
  progressMs: number
  at: number
  key: string
}

const lastPlayed = lastPlayedData as LastPlayed

function trackKey(status: SpotifyStatus) {
  return `${status.track}|${status.playedAt ?? ''}`
}

function formatTime(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function LastPlayedBanner() {
  const [status, setStatus] = useState<SpotifyStatus>({ ...lastPlayed, playing: false })
  const [anchor, setAnchor] = useState<ProgressAnchor | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let mounted = true
    let latestRequest = 0

    const refresh = async () => {
      const requestId = ++latestRequest
      try {
        const response = await fetch(apiUrl('/api/spotify'), { cache: 'no-store' })
        if (!response.ok) return

        const live = (await response.json()) as SpotifyStatus | null
        if (!mounted || requestId !== latestRequest || !live?.track) return

        const at = Date.now()
        const ageMs = Number.isFinite(live.ageMs) ? Math.max(0, live.ageMs!) : 0
        const snapshotAt = at - ageMs
        const nextAnchor: ProgressAnchor | null =
          typeof live.progressMs === 'number'
            ? { progressMs: live.progressMs, at: snapshotAt, key: trackKey(live) }
            : null

        setStatus(live)
        setNow(at)
        setAnchor((prev) => {
          if (!nextAnchor) return null
          if (!prev || prev.key !== nextAnchor.key) return nextAnchor

          // A cached snapshot already includes its age, so it should agree with
          // the locally projected position. Keep the smoother local anchor
          // unless there's a real jump (seek, resume on another device).
          const projected = prev.progressMs + Math.max(0, snapshotAt - prev.at)
          return Math.abs(nextAnchor.progressMs - projected) > 1000 ? nextAnchor : prev
        })
      } catch {
        // Keep the build-time fallback if the API isn't available.
      }
    }

    void refresh()

    const interval = window.setInterval(() => {
      void refresh()
    }, 3000)

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      mounted = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  // Advance the progress locally between API polls instead of waiting for the
  // next snapshot. Only needed while playing; a paused track stays put.
  useEffect(() => {
    if (!status.playing || !anchor) return
    const interval = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(interval)
  }, [status.playing, anchor])

  const progress = (() => {
    if (!anchor || anchor.key !== trackKey(status)) return null
    const duration = status.durationMs
    if (!duration || duration <= 0) return null

    const current = Math.min(duration, anchor.progressMs + (status.playing ? Math.max(0, now - anchor.at) : 0))
    return { current, duration, percent: Math.min(100, (current / duration) * 100) }
  })()

  // The queue is only meaningful while something is playing, and older
  // Spotify tokens don't have the playback-state scope to read it.
  const upNext = status.playing ? status.next : null

  return (
    <section className="card overflow-hidden sm:col-span-2">
      <a
        href={status.url}
        target="_blank"
        rel="noreferrer"
        className="group relative flex items-center gap-4 overflow-hidden p-3 sm:p-4"
        aria-label={`${status.playing ? 'Now playing' : 'Last played'} on Spotify: ${status.track} by ${status.artist}${
          progress ? `, ${formatTime(progress.current)} of ${formatTime(progress.duration)}` : ''
        }${upNext?.track ? `, up next: ${upNext.track} by ${upNext.artist}` : ''}`}
      >
        <img
          src={status.image}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-black/80" />

        <div className="relative min-w-0 flex-1 text-white">
          <div className="mb-1 flex items-center gap-2">
            <span className="rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium text-white/90">
              ▶ Spotify
            </span>
            <span className="label-eyebrow text-[10px] text-white/70">
              {status.playing ? 'Now playing' : 'Last played'}
            </span>
            {progress && (
              <span className="text-[10px] tabular-nums text-white/60">
                {formatTime(progress.current)} / {formatTime(progress.duration)}
              </span>
            )}
          </div>
          <p className="truncate text-base font-semibold sm:text-lg">{status.track}</p>
          <p className="truncate text-xs text-white/75 sm:text-sm">{status.artist}</p>

          {upNext?.track && (
            <div className="mt-1 flex min-w-0 items-center gap-1.5 border-t border-white/10 pt-1">
              {upNext.image && (
                <img
                  src={upNext.image}
                  alt=""
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-sm object-cover"
                />
              )}
              <span className="shrink-0 text-[9px] uppercase tracking-wide text-white/50">Up next</span>
              <span className="min-w-0 truncate text-[10px] leading-tight text-white/75">
                {upNext.track}
                {upNext.artist && <span className="text-white/50"> — {upNext.artist}</span>}
              </span>
            </div>
          )}
        </div>

        <img
          src={status.image}
          alt={status.album ? `${status.album} album art` : 'Album art'}
          className="relative h-14 w-14 shrink-0 rounded-xl object-cover transition-transform duration-300 group-hover:scale-105 sm:h-16 sm:w-16"
        />

        {progress && (
          <div
            className="absolute inset-x-0 bottom-0 h-1 bg-white/20"
            role="progressbar"
            aria-label="Track progress"
            aria-valuemin={0}
            aria-valuemax={progress.duration}
            aria-valuenow={Math.round(progress.current)}
          >
            <div
              className="relative h-full bg-[#1DB954] transition-[width] duration-500 ease-linear"
              style={{ width: `${progress.percent}%` }}
            >
              <span className="absolute top-1/2 right-0 h-2.5 w-2.5 -translate-y-1/2 translate-x-1/2 rounded-full bg-[#1DB954]" />
            </div>
          </div>
        )}
      </a>
    </section>
  )
}
