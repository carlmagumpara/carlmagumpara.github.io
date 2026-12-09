import { AdminGate } from '../../components/AdminGate'
import { AnalyticsDashboard } from '../../components/AnalyticsDashboard'
import { Eyebrow } from '../../components/Card'

export { Page }

function Page() {
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 md:px-0">
      <main className="flex grow flex-col py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <a href="/" className="link-brand text-sm font-semibold">
            ← Back to home
          </a>
          <a href="/dashboard/chat" className="link-brand text-sm font-semibold">
            Chat inbox →
          </a>
        </div>

        <section aria-labelledby="analytics-heading">
          <Eyebrow>Dashboard</Eyebrow>
          <h1 id="analytics-heading" className="brand-text mt-1 text-3xl font-bold sm:text-4xl">
            Site analytics
          </h1>
          <p className="text-muted mt-2 text-sm">
            A transparent look at how this portfolio gets used: views over time, popular pages, and where
            visitors click most.
          </p>
          <div className="mt-6">
            <AdminGate>
              <AnalyticsDashboard />
            </AdminGate>
          </div>
        </section>

        <footer className="text-muted pt-8 pb-2 text-center text-sm">
          Designed &amp; built by Carl Anthony Magumpara · © {new Date().getFullYear()}
        </footer>
      </main>
    </div>
  )
}
