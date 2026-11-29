import { useState } from 'react'
import { FiHeart } from 'react-icons/fi'
import { usePresence } from './LivePresence'
import { HEART_BURST_EVENT } from './ZoomEffects'
import { apiUrl } from '../lib/api'
import { getVisitorId } from '../lib/visitor'

/** Sends a heart to every other visitor using the shared presence socket. */
export function HeartButton() {
  const { sendHeart, status, heartCount, reportHeartCount } = usePresence()
  const [burst, setBurst] = useState(0)
  const disabled = status !== 'online'

  function send() {
    sendHeart()
    // A fresh key restarts the ping animation on rapid consecutive clicks.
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
    <div className="heart-control">
      <button
        type="button"
        onClick={send}
        disabled={disabled}
        className="theme-toggle heart-button cursor-pointer"
        aria-label={label}
        title={label}
      >
        <FiHeart className="h-5 w-5" />
        {burst > 0 && <span key={burst} className="heart-button-ping" aria-hidden="true" />}
      </button>
      {heartCount !== null && (
        <span
          className="heart-count"
          aria-label={`${heartCount} ${heartCount === 1 ? 'person has' : 'people have'} sent a heart`}
        >
          {heartCount}
        </span>
      )}
    </div>
  )
}
