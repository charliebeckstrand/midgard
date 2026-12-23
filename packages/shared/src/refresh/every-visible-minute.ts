const MINUTE = 60_000

/**
 * Runs `run` each minute while the tab is visible. A tab that comes back after
 * a minute or more with no run does not wait for the next one: it runs at once,
 * and the minute starts again.
 *
 * @internal
 * @remarks
 * The return compares the clock, not a count of skipped ticks, because a phone
 * stops the timers of a tab in the background.
 *
 * @returns A function that stops the runs.
 */
export function everyVisibleMinute(run: () => void): () => void {
	let last = Date.now()

	const start = () =>
		window.setInterval(() => {
			if (document.visibilityState === 'visible') runNow()
		}, MINUTE)

	let timer = start()

	function runNow() {
		last = Date.now()

		run()
	}

	function handleVisibilityChange() {
		if (document.visibilityState !== 'visible' || Date.now() - last < MINUTE) return

		window.clearInterval(timer)

		timer = start()

		runNow()
	}

	document.addEventListener('visibilitychange', handleVisibilityChange)

	return () => {
		document.removeEventListener('visibilitychange', handleVisibilityChange)

		window.clearInterval(timer)
	}
}
