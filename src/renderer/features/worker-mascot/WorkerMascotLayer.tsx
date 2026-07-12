import { useEffect, useMemo, useState } from 'react'
import { WorkerMascot } from './WorkerMascot'
import type { WorkerMascotLayerProps } from './mascot.types'

function useAnimationPause(enabled: boolean) {
  const [isPaused, setIsPaused] = useState(() => {
    if (!enabled || typeof document === 'undefined' || typeof window === 'undefined') return true
    return document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (!enabled || typeof document === 'undefined' || typeof window === 'undefined') return

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updatePauseState = () => {
      setIsPaused(document.hidden || reducedMotionQuery.matches)
    }

    updatePauseState()
    document.addEventListener('visibilitychange', updatePauseState)
    reducedMotionQuery.addEventListener('change', updatePauseState)

    return () => {
      document.removeEventListener('visibilitychange', updatePauseState)
      reducedMotionQuery.removeEventListener('change', updatePauseState)
    }
  }, [enabled])

  return isPaused
}

export function WorkerMascotLayer(props: WorkerMascotLayerProps) {
  const { enabled, position } = props
  const paused = useAnimationPause(enabled)

  const positionClass = useMemo(() => {
    if (position === 'worker-card') return 'absolute bottom-3 right-3'
    if (position === 'dashboard-footer') return 'relative ml-auto max-w-xs'
    return 'fixed bottom-5 right-5 z-20 max-w-xs'
  }, [position])

  if (!enabled) return null

  return (
    <div className={`${positionClass} pointer-events-none`}>
      <WorkerMascot {...props} paused={paused} />
    </div>
  )
}
