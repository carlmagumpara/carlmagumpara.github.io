import { FiEye } from 'react-icons/fi'
import { CountUp } from './CountUp'
import { usePresence } from './LivePresence'

/** Compact icon + count of everyone currently on the page. */
export function LiveVisitors() {
  const { users, count, status } = usePresence()
  const names = status === 'online' ? [...users.map((user) => user.name), 'You'] : []

  return (
    <div
      className="visitor-badge"
      data-status={status}
      role="status"
      aria-live="polite"
      title={names.length ? names.join(', ') : `Currently ${status}`}
    >
      <FiEye className="visitor-stat-icon" aria-hidden="true" />
      <span className="tabular-nums">
        {status === 'online' ? <CountUp value={count} /> : status === 'connecting' ? '…' : '—'}
      </span>
    </div>
  )
}
