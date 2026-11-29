import { useState } from 'react'
import { FiHeart } from 'react-icons/fi'
import { CountUp } from './CountUp'
import { usePresence } from './LivePresence'
import { HEART_BURST_EVENT } from './ZoomEffects'
import { apiUrl } from '../lib/api'
import { getVisitorId } from '../lib/visitor'

/** Clickable heart + unique-heart count, shown with the other stat icons. */
export function HeartButton() {
  const { sendHeart, status, heartCount, reportHeartCount } = usePresence()
  const [burst, setBurst] = useState(0)
  const disabled = status !== 'online'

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

  const label = disabled ? 'Connecting to visitors…' : 'Send a heart to everyone here'

  return (
    <button
      type="button"
      onClick={send}
      disabled={disabled}
      className="visitor-badge heart-badge cursor-pointer"
      aria-label={label}
      title={label}
    >
      <FiHeart
        key={burst}
        className={`visitor-stat-icon${burst > 0 ? ' heart-badge-pulse' : ''}`}
        aria-hidden="true"
      />
      {heartCount !== null && (
        <span className="tabular-nums">
          <CountUp value={heartCount} />
        </span>
      )}
    </button>
  )
}
