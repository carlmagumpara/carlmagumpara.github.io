import { AdminGate } from '../../components/AdminGate'
import { AnalyticsDashboard } from '../../components/AnalyticsDashboard'

export { Page }

function Page() {
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 md:px-0">
      <main className="flex grow flex-col py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <a href="/" className="link-brand text-sm font-semibold">
            ← Back to home
          </a>
        </div>

        <section aria-labelledby="analytics-heading">
          <h1 id="analytics-heading" className="sr-only">
            Site analytics
          </h1>
          <AdminGate
            actions={
              <a href="/dashboard/chat" className="link-brand font-semibold">
                Chat inbox →
              </a>
            }
          >
            <AnalyticsDashboard />
          </AdminGate>
        </section>

        <footer className="text-muted pt-8 pb-2 text-center text-sm">
          Designed &amp; built by Carl Anthony Magumpara · © {new Date().getFullYear()}
        </footer>
      </main>
    </div>
  )
}
