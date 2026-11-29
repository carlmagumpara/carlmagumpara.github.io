// A "fade down, then fade up" page transition for Vike's lifecycle hooks.
//
// The page being left is snapshotted into a fixed "stage" that sits above the
// live content. Once Vike has rendered the next route, a snapshot of the new
// page is layered on top. The old page fades down and out, then the new page
// fades up into place. This runs on every navigation.
//
// The real [data-page-content] node is never moved or replaced; it is only
// hidden while the stage covers it, so React/Vike stay in control of the DOM.

const EXIT_MS = 300
const ENTRANCE_MS = 440
const EXIT_EASING = 'cubic-bezier(0.4, 0, 1, 1)'
const ENTRANCE_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)'
const FADE_DISTANCE = 56
const SAFETY_TIMEOUT_MS = 3000

const EXIT_FRAMES: Keyframe[] = [
  { transform: 'translateY(0)', opacity: 1 },
  { transform: `translateY(${FADE_DISTANCE}px)`, opacity: 0 }
]
const ENTRANCE_FRAMES: Keyframe[] = [
  { transform: `translateY(${FADE_DISTANCE}px)`, opacity: 0 },
  { transform: 'translateY(0)', opacity: 1 }
]

let safetyTimer: number | undefined
let stage: HTMLElement | null = null
let liveContent: HTMLElement | null = null

function getContent(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  return document.querySelector<HTMLElement>('[data-page-content]')
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Remove the stage and restore the live page to its normal visible state. */
function cleanup(): void {
  if (typeof window === 'undefined') return
  window.clearTimeout(safetyTimer)
  safetyTimer = undefined

  if (stage) {
    stage.getAnimations({ subtree: true }).forEach((animation) => animation.cancel())
    stage.remove()
    stage = null
  }
  if (liveContent) {
    liveContent.style.visibility = ''
    liveContent = null
  }
}

/**
 * Clone the routed content into a transition face. The clone is offset by the
 * current scroll position so it aligns with what the visitor was actually
 * looking at.
 */
function makeFace(source: HTMLElement, scrollY: number, variant: 'outgoing' | 'incoming') {
  const face = document.createElement('div')
  face.className = `page-transition-face page-transition-face--${variant}`
  face.setAttribute('aria-hidden', 'true')

  const clone = source.cloneNode(true) as HTMLElement
  clone.removeAttribute('data-page-content')
  clone.classList.add('page-transition-face__content')
  clone.style.visibility = 'visible' // the live node may be hidden at this point
  clone.style.transform = `translateY(${-scrollY}px)`
  clone.setAttribute('aria-hidden', 'true')
  clone.setAttribute('inert', '')
  face.appendChild(clone)

  return face
}

/** Park the incoming face below its final spot and transparent until its turn. */
function applyStartState(element: HTMLElement, keyframes: Keyframe[]): void {
  const first = keyframes[0]
  if (first.opacity !== undefined) element.style.opacity = String(first.opacity)
  if (first.transform !== undefined) element.style.transform = String(first.transform)
}

/**
 * Snapshot the current page before Vike swaps in the next one. Nothing moves
 * yet — the clone simply covers the live content — so the transition can run
 * with both faces present in endPageTransition.
 */
export function beginPageTransition(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve()

  // A previous transition may still be running (rapid clicks / aborted nav).
  cleanup()

  const content = getContent()
  if (!content || prefersReducedMotion()) return Promise.resolve()

  liveContent = content
  content.style.visibility = 'hidden'

  const stageElement = document.createElement('div')
  stageElement.className = 'page-transition-stage'
  document.body.appendChild(stageElement)
  stage = stageElement

  stageElement.appendChild(makeFace(content, window.scrollY, 'outgoing'))

  // If the end hook never arrives, make sure the page can't stay hidden.
  // Check identity so a stale timer can never tear down a newer transition.
  const capturedStage = stageElement
  safetyTimer = window.setTimeout(() => {
    if (stage === capturedStage) cleanup()
  }, SAFETY_TIMEOUT_MS)
  return Promise.resolve()
}

/** Fade the old page down, then fade the freshly rendered page up. */
export function endPageTransition(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  window.clearTimeout(safetyTimer)
  safetyTimer = undefined

  const content = getContent()
  const outgoingFace = stage?.querySelector<HTMLElement>('.page-transition-face--outgoing')
  if (!stage || !content || !outgoingFace || prefersReducedMotion()) {
    cleanup()
    return
  }

  const capturedStage = stage
  const incomingFace = makeFace(content, window.scrollY, 'incoming')
  applyStartState(incomingFace, ENTRANCE_FRAMES)
  stage.appendChild(incomingFace)

  const exitAnimation = outgoingFace.animate(EXIT_FRAMES, {
    duration: EXIT_MS,
    easing: EXIT_EASING,
    fill: 'forwards'
  })

  // A rapid second navigation cancels this animation; don't let its rejected
  // promise clean up the *new* stage that replaced this one.
  const finish = () => {
    if (stage === capturedStage) cleanup()
  }

  void exitAnimation.finished.then(() => {
    if (stage !== capturedStage) return
    const entranceAnimation = incomingFace.animate(ENTRANCE_FRAMES, {
      duration: ENTRANCE_MS,
      easing: ENTRANCE_EASING,
      fill: 'forwards'
    })
    void entranceAnimation.finished.then(finish, finish)
  }, finish)
}
