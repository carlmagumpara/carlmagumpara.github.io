import { useEffect, useRef, useState } from 'react'
import { FiArrowUp } from 'react-icons/fi'

/** Appears after the visitor scrolls down and smoothly returns them to the top. */
export function ScrollToTop() {
  const [visible, setVisible] = useState(false)
  const frameRef = useRef(0)

  useEffect(() => {
    const update = () => {
      frameRef.current = 0
      setVisible(window.scrollY > 400)
    }
    const onScroll = () => {
      if (!frameRef.current) frameRef.current = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
    }
  }, [])

  const scrollToTop = () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, left: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
  }

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Back to top"
      title="Back to top"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className={`group fixed right-4 bottom-4 z-50 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-base-200 bg-base-100 text-base-content shadow-lg transition-all duration-300 hover:border-brand-start hover:text-brand-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-start sm:right-6 sm:bottom-6 ${
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
      }`}
    >
      <FiArrowUp
        className="h-5 w-5 transition-transform duration-300 group-hover:-translate-y-0.5"
        aria-hidden="true"
      />
    </button>
  )
}
