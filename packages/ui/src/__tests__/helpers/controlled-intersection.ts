import { act } from '@testing-library/react'
import type { ReactElement } from 'react'
import { renderToString } from 'react-dom/server'
import { controlIntersection } from './intersection-stub'

/**
 * A controlled `IntersectionObserver` for the suites of a mount policy, and the
 * server markup that such a policy renders.
 *
 * Not re-exported from `helpers/index.ts`. Only the suites of the chat embeds
 * and of the dashboard mount policy use this module.
 */

/** The controls of the stub observer that {@link installControlledObserver} takes. */
export type ControlledObserver = {
	/**
	 * Reports each target under observation as in or out of view. Each target
	 * stays under observation, as it does during a scroll, until its observer
	 * stops the watch.
	 */
	report: (isIntersecting: boolean) => void
	/** Reports each observed target as in view once, and then forgets it. */
	reveal: () => void
	/** The number of targets that the observers watched. */
	observed: () => number
}

/**
 * Takes control of the stub of `IntersectionObserver`, so that nothing
 * intersects until the test says so.
 *
 * @remarks
 * By default the stub reports each target as in view when an observer watches
 * it. A suite that states the deferral of a mount policy takes control of the
 * stub with this function. Call it in a case or in a `beforeEach`.
 *
 * The jsdom setup puts the default back after each test
 * (`releaseIntersection` in `helpers/intersection-stub.ts`), so no caller
 * restores it.
 *
 * @returns The controls of the observer.
 */
export function installControlledObserver(): ControlledObserver {
	const stub = controlIntersection()

	const send = (isIntersecting: boolean, forget: boolean) => {
		act(() => {
			for (const watch of stub.watches()) {
				if (forget) stub.forget(watch)

				watch.observer.report(watch.target, isIntersecting)
			}
		})
	}

	return {
		report: (isIntersecting) => send(isIntersecting, false),
		reveal: () => send(true, true),
		observed: stub.observed,
	}
}

/**
 * The server markup of `element`, as HTML text. `serverMarkup` of
 * `helpers/hydrate.tsx` gives the same markup in a node.
 *
 * @remarks
 * A server has no `IntersectionObserver`, so the markup renders with no
 * observer. The `finally` puts
 * the observer back, because a hydration in the same case needs it.
 *
 * @param element - The element to render.
 * @returns The markup.
 */
export function serverHtml(element: ReactElement): string {
	const observer = window.IntersectionObserver

	Reflect.deleteProperty(window, 'IntersectionObserver')

	try {
		return renderToString(element)
	} finally {
		window.IntersectionObserver = observer
	}
}
