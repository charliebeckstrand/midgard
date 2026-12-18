import { act } from '@testing-library/react'
import * as React from 'react'

/**
 * The `IntersectionObserver` of the jsdom suites. `setup/jsdom-stubs.ts`
 * installs it, and {@link controlIntersection} lets a case drive it.
 *
 * @remarks
 * jsdom lays nothing out, so it cannot answer whether an element is on screen.
 * A stub that stays silent answers "nothing is ever visible", which is the
 * wrong default: a viewport gate defers work that is otherwise correct, so a
 * silent observer hides content from every test that renders behind one. When
 * the environment cannot tell, show it. Thus by default the stub reports each
 * target as intersecting, once, when an observer watches it.
 *
 * The stub reports that entry in a microtask, in `act` ({@link reportInAct}),
 * as a browser reports it after the `observe` call returns. Motion shares one
 * observer among the elements of each root and each set of options. Its
 * `useInView` keeps the stop function that `observeIntersection` returns, and
 * calls it in the callback. A report in the `observe` call gets to the
 * callback before that function exists.
 *
 * Motion keeps each shared observer for the life of its document, and the
 * document lives across the cases of a worker. Thus a case cannot install a new
 * class for one case: the observer of an earlier case stays in use. The mode
 * of this stub is a module state that each instance reads. A case switches it
 * with {@link controlIntersection}, and {@link releaseIntersection} puts the
 * default back after each case.
 */

/** The internals of React that hold the queue of the open `act` scope. */
const { __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: internals } =
	React as unknown as {
		__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { actQueue: unknown[] | null }
	}

/**
 * Runs `report` in the `act` scope that is open, or in a scope of its own when
 * no scope is open.
 *
 * @remarks
 * An awaited `act` keeps its queue for a task after its callback ends, and
 * flushes the queue in that task. An observer can start in an effect of the
 * flush. A new `act` in that gap removes the queue when it ends. Thus each
 * update after it is outside `act`, also an update that has no relation to
 * the observer. React has no public API that tells whether a scope is open,
 * so the stub reads the queue.
 */
function reportInAct(report: () => void): void {
	if (internals.actQueue === null) act(report)
	else report()
}

type Watch = { target: Element; observer: StubIntersectionObserver }

/** Whether a case drives the intersection. */
let controlled = false

/** The targets under observation while a case drives the intersection. */
const watches: Watch[] = []

/** The number of targets that the observers watched since the case took control. */
let observed = 0

/** An `IntersectionObserver` that reports each target as in view, or that a case drives. */
export class StubIntersectionObserver implements IntersectionObserver {
	readonly root: Element | Document | null = null
	readonly rootMargin: string = '0px'
	readonly scrollMargin: string = '0px'
	readonly thresholds: ReadonlyArray<number> = [0]

	private readonly callback: IntersectionObserverCallback

	constructor(callback: IntersectionObserverCallback) {
		this.callback = callback
	}

	observe(target: Element): void {
		if (controlled) {
			observed += 1

			watches.push({ target, observer: this })

			return
		}

		queueMicrotask(() => reportInAct(() => this.report(target, true)))
	}

	unobserve(target: Element): void {
		const index = watches.findIndex((watch) => watch.target === target && watch.observer === this)

		if (index !== -1) watches.splice(index, 1)
	}

	disconnect(): void {
		for (let index = watches.length - 1; index >= 0; index -= 1) {
			if (watches[index]?.observer === this) watches.splice(index, 1)
		}
	}

	takeRecords(): IntersectionObserverEntry[] {
		return []
	}

	/** Gives the callback one entry for `target`. */
	report(target: Element, isIntersecting: boolean): void {
		this.callback([{ target, isIntersecting } as IntersectionObserverEntry], this)
	}
}

/** The controls that {@link controlIntersection} gives a case. */
export type IntersectionControls = {
	/** The targets under observation. */
	watches: () => readonly Watch[]
	/** Stops the observation of `watch`. */
	forget: (watch: Watch) => void
	/** The number of targets that the observers watched since the case took control. */
	observed: () => number
}

/**
 * Lets the case drive the intersection: from now on, nothing intersects until
 * the case says so.
 *
 * @returns The controls of the stub.
 */
export function controlIntersection(): IntersectionControls {
	controlled = true

	watches.length = 0

	observed = 0

	return {
		watches: () => [...watches],
		forget: (watch) => watch.observer.unobserve(watch.target),
		observed: () => observed,
	}
}

/** Puts back the default stub, which reports each target as in view. The jsdom setup calls this after each case. */
export function releaseIntersection(): void {
	controlled = false

	watches.length = 0

	observed = 0
}
