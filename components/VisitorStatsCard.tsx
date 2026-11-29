import { useState } from 'react'
import type { ReactNode } from 'react'
import { FiCalendar, FiEye, FiHeart, FiUsers } from 'react-icons/fi'
import { apiUrl } from '../lib/api'
import { getVisitorId } from '../lib/visitor'
import { Card, Eyebrow } from './Card'
import { CountUp } from './CountUp'
import { usePresence } from './LivePresence'
import { HEART_BURST_EVENT } from './ZoomEffects'

const tileClass =
  'flex min-w-0 items-center gap-3 rounded-xl bg-base-200/70 px-3 py-2.5 text-left'

function StatValue({ value }: { value: number | string }) {
  return typeof value === 'number' ? <CountUp value={value} /> : <>{value}</>
}

function StatTile({
  icon,
  label,
  value,
  title
}: {
  icon: ReactNode
  label: string
  value: number | string
  title?: string
}) {
  return (
    <div className={tileClass} role="status" aria-live="polite" title={title}>
      <span className="text-brand-start shrink-0 text-lg" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="label-eyebrow text-faint block truncate text-[10px]">{label}</span>
        <span className="block text-xl font-semibold tabular-nums">
          <StatValue value={value} />
        </span>
      </span>
    </div>
  )
}

/** Live visitor analytics: unique visitors, today, current viewers, and hearts. */
export function VisitorStatsCard() {
  const { users, count, status, visitorStats, heartCount, sendHeart, reportHeartCount } = usePresence()
  const [burst, setBurst] = useState(0)
  const disabled = status !== 'online'

  const viewerNames = status === 'online' ? [...users.map((user) => user.name), 'You'] : []

  function send() {
    sendHeart()
    // A fresh key restarts the icon pulse on rapid consecutive clicks.
    setBurst((value) => value + 1)
    window.dispatchEvent(new CustomEvent(HEART_BURST_EVENT))

    // The API dedupes by visitor id in Upstash Redis: one heart per person.
    void (async () => {
      try {
        const response = await fetch(apiUrl('/api/hearts'), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: getVisitorId(),
          keepalive: true
        })
        if (!response.ok) return
        const data: unknown = await response.json()
        const count = (data as { count?: unknown } | null)?.count
        if (typeof count === 'number') reportHeartCount(count)
      } catch {
        // Keep the last known count when the counter is unavailable.
      }
    })()
  }

  const heartLabel = disabled ? 'Connecting to visitors…' : 'Send a heart to everyone here'

  return (
    <Card className="order-4" id="visitor-analytics">
      <Eyebrow>Live analytics</Eyebrow>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <StatTile
          icon={<FiUsers />}
          label="Unique visitors"
          value={visitorStats?.total ?? '—'}
          title="All-time unique visitors"
        />
        <StatTile
          icon={<FiCalendar />}
          label="Visitors today"
          value={visitorStats?.today ?? '—'}
          title="Unique visitors today"
        />
        <StatTile
          icon={<FiEye />}
          label="Current viewers"
          value={status === 'online' ? count : status === 'connecting' ? '…' : '—'}
          title={viewerNames.length ? viewerNames.join(', ') : `Currently ${status}`}
        />
        <button
          type="button"
          onClick={send}
          disabled={disabled}
          className={`${tileClass} heart-stat-tile`}
          aria-label={heartLabel}
          title={heartLabel}
        >
          <FiHeart
            key={burst}
            className={`text-brand-start shrink-0 text-lg${burst > 0 ? ' heart-stat-pulse' : ''}`}
            aria-hidden="true"
          />
          <span className="min-w-0">
            <span className="label-eyebrow text-faint block truncate text-[10px]">Hearts</span>
            <span className="block text-xl font-semibold tabular-nums">
              <StatValue value={heartCount ?? '—'} />
            </span>
          </span>
        </button>
      </div>
    </Card>
  )
}
