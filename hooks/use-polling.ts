"use client"
import { useCallback, useEffect, useRef } from "react"

type Options = {
  /** Delay after activity, in ms. */
  interval: number
  /** Longest delay once nothing has changed for a while. Defaults to `interval` (no slow-down). */
  maxInterval?: number
  enabled?: boolean
}

/**
 * Polls while the tab is visible. Each request starts only after the previous
 * one finishes, hidden tabs make no requests, and returning to the tab refreshes
 * straight away. `poll` resolves to true when something changed; otherwise the
 * delay grows by half each time, up to `maxInterval`.
 *
 * Returns `wake()`, which resets the delay (call it when the user is active).
 */
export function usePolling(
  poll: () => Promise<boolean | void>,
  { interval, maxInterval = interval, enabled = true }: Options,
) {
  const pollRef = useRef(poll)
  useEffect(() => {
    pollRef.current = poll
  })
  const wakeRef = useRef<() => void>(() => {})

  useEffect(() => {
    if (!enabled) return
    let stopped = false
    let running = false
    let delay = interval
    let lastRun = Date.now()
    let timer: number | undefined

    const schedule = () => {
      window.clearTimeout(timer)
      if (!stopped && document.visibilityState !== "hidden") timer = window.setTimeout(run, delay)
    }
    const run = async () => {
      if (stopped || running) return
      running = true
      lastRun = Date.now()
      let changed = false
      try {
        changed = (await pollRef.current()) === true
      } catch {
        /* transient errors are ignored; the next poll retries */
      }
      running = false
      delay = changed ? interval : Math.min(delay * 1.5, maxInterval)
      schedule()
    }
    const onVisibility = () => {
      if (document.visibilityState === "hidden") return window.clearTimeout(timer)
      delay = interval
      // Don't refetch when someone is just flicking between tabs.
      if (Date.now() - lastRun >= interval) void run()
      else schedule()
    }

    wakeRef.current = () => {
      if (delay === interval) return
      delay = interval
      if (!running) schedule()
    }
    document.addEventListener("visibilitychange", onVisibility)
    schedule()
    return () => {
      stopped = true
      wakeRef.current = () => {}
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [enabled, interval, maxInterval])

  return useCallback(() => wakeRef.current(), [])
}
