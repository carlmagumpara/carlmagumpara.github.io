import { AdminGate } from '../../components/AdminGate'
import { AnalyticsDashboard } from '../../components/AnalyticsDashboard'

export { Page }

function Page() {
  return (
    <AdminGate section="dashboard">
      <AnalyticsDashboard />
    </AdminGate>
  )
}
