/**
 * The setup file of the test suite of each app. The vitest config of an app
 * names it in `setupFiles` as `shared/testing/setup`.
 *
 * @remarks A suite in the node environment loads this file too. The parts that
 * need a DOM run only when `window` exists.
 */

// This import adds the DOM matchers of jest-dom, such as `toBeInTheDocument`. A
// file in the node environment loads it too, and a matcher reads the DOM only
// when a case calls it.
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, inject, vi } from 'vitest'

declare module 'vitest' {
	interface ProvidedContext {
		asyncUtilTimeout: number
	}
}

// A browser resolves a same-origin path, and the `Request` of Node takes only an
// absolute URL. A setup file runs before the test file imports its modules.
globalThis.Request = class extends Request {
	constructor(input: RequestInfo | URL, init?: RequestInit) {
		super(typeof input === 'string' ? new URL(input, 'http://localhost') : input, init)
	}
}

// The budget of `waitFor` and `findBy` comes from the shared config
// (`vitest.shared.mts`), which sets it with `testTimeout` for the speed of the
// machine.
configure({ asyncUtilTimeout: inject('asyncUtilTimeout') })

/**
 * Ends the fake clock that a case leaves, also after an unmount or a timer that throws.
 *
 * @remarks A clock with `shouldAdvanceTime` goes on after jsdom is gone, and a late timer of
 * React Query then throws. jsdom draws its frames on the fake clock too, so the timers that are
 * left run first.
 */
function endFakeClock() {
	try {
		if (vi.isFakeTimers()) vi.runAllTimers()
	} finally {
		vi.useRealTimers()
	}
}

if (typeof window !== 'undefined') {
	afterEach(() => {
		try {
			// The config sets no `globals`, so Testing Library does not unmount on its own.
			cleanup()
		} finally {
			endFakeClock()
		}
	})

	// jsdom has no `ResizeObserver`. Panels, tab lists, and menus measure
	// themselves with one. No case reads the callback, so the stub is inert.
	window.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	}

	// jsdom matches a media query against its own viewport, which is wide. The
	// suites render the layout where no query matches, as the narrow drawer
	// layout, so the stub matches no query.
	window.matchMedia = (query) =>
		Object.assign(new EventTarget(), {
			matches: false,
			media: query,
			onchange: null,
			addListener() {},
			removeListener() {},
		})

	// jsdom has no animation engine, and the panel of an overlay leaves the page at
	// the end of an animation. An animation ends on the next frame.
	Element.prototype.animate ??= () => {
		const frame = requestAnimationFrame(() =>
			animation.onfinish?.(new Event('finish') as AnimationPlaybackEvent),
		)

		const animation = {
			effect: null,
			onfinish: null,
			cancel: () => cancelAnimationFrame(frame),
		} as unknown as Animation

		return animation
	}

	// jsdom has no layout, so it cannot answer whether an element renders. The
	// roving focus of a list skips an element that does not render. When the
	// suite cannot tell, it shows the element.
	Element.prototype.checkVisibility ??= () => true

	// jsdom has no layout, and a trail measures the text of its crumbs.
	Range.prototype.getBoundingClientRect ??= () => new DOMRect()

	// A tooltip measures the lines of its text to fit its width to them. With no
	// line, it keeps its width.
	Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList
}
