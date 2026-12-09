import { ChatAdmin } from '../../../components/ChatAdmin'

export { Page }

function Page() {
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 md:px-0">
      <main className="flex grow flex-col py-8">
        <a href="/dashboard" className="link-brand mb-4 text-sm font-semibold">
          ← Back to analytics
        </a>

        <ChatAdmin embedded />

        <footer className="text-muted pt-8 pb-2 text-center text-sm">
          Designed &amp; built by Carl Anthony Magumpara · © {new Date().getFullYear()}
        </footer>
      </main>
    </div>
  )
}
