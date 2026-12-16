'use client'

import type { Dispatch } from 'react'
import { useEffect, useRef } from 'react'
import type { FieldCheck, FormAction, SettledCheck } from './engine/types'

/**
 * Starts one check: waits `check.wait`, runs it, and reports its result. A
 * check that rejects reports `null`, and the rejection goes on, so the console
 * shows it.
 *
 * @returns Cancels the check. A cancelled check reports nothing.
 * @internal
 */
function startCheck(
	name: string,
	check: FieldCheck,
	report: (settled: SettledCheck) => void,
): () => void {
	let live = true

	const start = () => {
		check.run().then(
			(issues) => {
				if (live) report({ name, check, issues })
			},
			(error: unknown) => {
				if (live) report({ name, check, issues: null })

				throw error
			},
		)
	}

	// A check with no wait starts now, so its result lands with its promise.
	if (check.wait === 0) {
		start()

		return () => {
			live = false
		}
	}

	const timer = setTimeout(start, check.wait)

	return () => {
		live = false

		clearTimeout(timer)
	}
}

/**
 * Runs the checks of the form state: each validation of a field that waits.
 * It starts each new check, and cancels each check that leaves the map, such
 * as a check that a later value of its field replaced. The results that come
 * in one microtask reach the reducer in one `settle-checks` action.
 *
 * @remarks An unmount and a hide by `<Activity>` cancel each check. A show
 * starts again each check that the state still holds.
 * @internal
 */
export function useFormChecks<T>(
	checks: Record<string, FieldCheck>,
	dispatch: Dispatch<FormAction<T>>,
): void {
	// The cancel function of each check that runs.
	const runningRef = useRef(new Map<FieldCheck, () => void>())

	// The results that wait for the next `settle-checks` action.
	const settledRef = useRef<SettledCheck[]>([])

	useEffect(() => {
		const running = runningRef.current

		const live = new Set(Object.values(checks))

		for (const [check, cancel] of running) {
			if (live.has(check)) continue

			cancel()

			running.delete(check)
		}

		// A check that ended stays in `running` until it leaves the map, so a
		// commit before its result lands does not start it again.
		const report = (settled: SettledCheck) => {
			const queue = settledRef.current

			queue.push(settled)

			if (queue.length > 1) return

			queueMicrotask(() => {
				settledRef.current = []

				dispatch({ type: 'settle-checks', settled: queue })
			})
		}

		for (const name in checks) {
			const check = checks[name] as FieldCheck

			if (!running.has(check)) running.set(check, startCheck(name, check, report))
		}
	}, [checks, dispatch])

	useEffect(() => {
		const running = runningRef.current

		return () => {
			for (const cancel of running.values()) cancel()

			running.clear()
		}
	}, [])
}
