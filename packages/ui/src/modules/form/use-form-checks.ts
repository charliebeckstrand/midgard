'use client'

import type { Dispatch } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import type { CheckResult, FieldCheck, FormAction, SettledCheck } from './engine/types'

/** The longest wait for an answer, in milliseconds. Without it, a server that never answers keeps a submit locked. */
const ANSWER_LIMIT = 10_000

/** A check that waits for its debounce or its answer. */
type CheckRun = {
	/** Asks now, when the check still waits for its debounce. */
	askNow: () => void
	/** Aborts the check, which then settles as failed. */
	cancel: () => void
	settled: Promise<SettledCheck>
	/** Whether a submit waits for the check. */
	awaited: boolean
}

/**
 * Starts one check: waits `check.wait`, then asks. A check that rejects, or has
 * no answer in {@link ANSWER_LIMIT}, settles as failed. A rejection also goes to
 * the console.
 *
 * @internal
 */
function startCheck(check: FieldCheck): CheckRun {
	const controller = new AbortController()

	const { signal } = controller

	let timer: ReturnType<typeof setTimeout> | undefined

	let asked = false

	let settle: (result: CheckResult) => void = () => {}

	const settled = new Promise<SettledCheck>((resolve) => {
		settle = (result) => {
			clearTimeout(timer)

			resolve({ check, result })
		}
	})

	signal.addEventListener('abort', () => settle('failed'))

	const askNow = () => {
		if (asked || signal.aborted) return

		asked = true

		clearTimeout(timer)

		timer = setTimeout(() => controller.abort(), ANSWER_LIMIT)

		check.ask(signal).then(
			(issues) => settle({ issues }),
			(error: unknown) => {
				if (!signal.aborted) reportError(error)

				settle('failed')
			},
		)
	}

	if (check.wait === 0) askNow()
	else timer = setTimeout(askNow, check.wait)

	return { askNow, cancel: () => controller.abort(), settled, awaited: false }
}

/**
 * Asks the open checks of the form state, and aborts each check that leaves the
 * state, such as a check that a later question of its field replaced. The
 * results that come in one microtask reach the reducer in one `settle-checks`
 * action.
 *
 * @returns Asks the given checks now, and waits for their results, in the same
 * order. A write does not abort a check that a submit waits for, because the
 * submit sends the values that the check is about. The end of the submit does.
 * @remarks An unmount and a hide by `<Activity>` abort each check. A show asks
 * again each check that is open in the state.
 * @internal
 */
export function useFormChecks<T>(
	checks: Record<string, FieldCheck>,
	submitting: boolean,
	dispatch: Dispatch<FormAction<T>>,
): (open: readonly FieldCheck[]) => Promise<SettledCheck[]> {
	const runsRef = useRef(new Map<FieldCheck, CheckRun>())

	// The results that wait for the next `settle-checks` action.
	const settledRef = useRef<SettledCheck[]>([])

	const start = useCallback(
		(check: FieldCheck): CheckRun => {
			const runs = runsRef.current

			const current = runs.get(check)

			if (current) return current

			const run = startCheck(check)

			runs.set(check, run)

			run.settled.then((settled) => {
				// A hide dropped the run, and the state keeps the check open for a show.
				if (runs.get(check) !== run) return

				const queue = settledRef.current

				queue.push(settled)

				if (queue.length > 1) return

				queueMicrotask(() => {
					settledRef.current = []

					dispatch({ type: 'settle-checks', settled: queue })
				})
			})

			return run
		},
		[dispatch],
	)

	useEffect(() => {
		const runs = runsRef.current

		const live = new Set(Object.values(checks))

		for (const [check, run] of runs) {
			if (live.has(check) || (submitting && run.awaited)) continue

			runs.delete(check)

			run.cancel()
		}

		for (const check of live) if (check.result === undefined) start(check)
	}, [checks, submitting, start])

	useEffect(() => {
		const runs = runsRef.current

		return () => {
			for (const run of runs.values()) run.cancel()

			runs.clear()
		}
	}, [])

	return useCallback(
		(open) =>
			Promise.all(
				open.map((check) => {
					const run = start(check)

					run.awaited = true

					run.askNow()

					return run.settled
				}),
			),
		[start],
	)
}
