import React, { useCallback, useState } from 'react'
import { Loader } from '../components/Loader'
import { LoaderContext } from '../components/LoaderContext'
import { ThemeToggle } from '../components/ThemeToggle'
import { ZoomEffects } from '../components/ZoomEffects'
import { HeartButton } from '../components/HeartButton'
import { FloatingHearts } from '../components/FloatingHearts'
import { LiveCursors } from '../components/LiveCursors'
import NeonCursor from '../components/NeonCursor'
import { CardIntro } from '../components/CardIntro'
import { LivePresenceProvider } from '../components/LivePresence'
import { AnalyticsTracker } from '../components/AnalyticsTracker'
import { LiveVisitors } from '../components/LiveVisitors'
import { UniqueVisitors } from '../components/UniqueVisitors'
import PhysicsPlayground from '../components/PhysicsPlayground'
import { ChatWidget } from '../components/ChatWidget'
import '../styles.css'

export { Layout }

function Layout({ children }: { children: React.ReactNode }) {
  const [loaderDone, setLoaderDone] = useState(false)
  const handleLoaderDone = useCallback(() => setLoaderDone(true), [])

  return (
    <LoaderContext.Provider value={loaderDone}>
      <LivePresenceProvider>
        <AnalyticsTracker />
        <Loader onDone={handleLoaderDone} />
        <ZoomEffects />
        {/* The theme toggle stays in the top-right control cluster. */}
        <div className="fixed top-4 right-4 z-50 sm:top-6 sm:right-6">
          <ThemeToggle />
        </div>
        <LiveCursors />
        <NeonCursor />
        <CardIntro />
        <FloatingHearts />
        <div className="visitor-stats">
          <UniqueVisitors />
          <LiveVisitors />
          <HeartButton />
        </div>
        <ChatWidget />
        {/*<PhysicsPlayground />*/}
        {/* Routed content fades on navigation; the fixed controls above stay put. */}
        <div className="page-content" data-page-content>
          {children}
        </div>
      </LivePresenceProvider>
    </LoaderContext.Provider>
  )
}
