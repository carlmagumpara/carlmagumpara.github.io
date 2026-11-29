import { FiCalendar, FiUsers } from 'react-icons/fi'
import { CountUp } from './CountUp'
import { usePresence } from './LivePresence'

/**
 * All-time and daily unique visitor counts as compact icon + number badges.
 * The provider keeps these fresh via the shared presence socket.
 */
export function UniqueVisitors() {
  const { visitorStats } = usePresence()
  if (!visitorStats) return null

  return (
    <>
      <div className="visitor-badge" role="status" aria-live="polite" title="Unique visitors">
        <FiUsers className="visitor-stat-icon" aria-hidden="true" />
        <span className="tabular-nums">
          <CountUp value={visitorStats.total} />
        </span>
      </div>
      <div className="visitor-badge" role="status" aria-live="polite" title="Visitors today">
        <FiCalendar className="visitor-stat-icon" aria-hidden="true" />
        <span className="tabular-nums">
          <CountUp value={visitorStats.today} />
        </span>
      </div>
    </>
  )
}
