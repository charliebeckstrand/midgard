import { subscribeOverlaySignal } from '../../utilities/layer-stack.ts'

// The readings of the viewport: the heights that place a surface fixed to an
// edge. On a phone they change as the toolbars of the browser collapse, and a
// bug of a sheet or of a sticky bar often comes from the difference. No
// browser API gives the `svh`, `dvh`, and `lvh` heights, so a hidden probe
// measures them. A reading writes one console line, such as
// `[viewport] resize window 664 visual 664+0 svh 664 dvh 745 lvh 745 safe 47/34`.

/** The heights of the viewport in pixels. */
export type ViewportReading = {
	window: number
	visual: { height: number; offsetTop: number }
	svh: number
	dvh: number
	lvh: number
	safe: { top: number; bottom: number }
}

/** A hidden box with one child for each height, and one for the safe areas. */
function createProbe(): HTMLElement {
	const probe = document.createElement('div')

	probe.setAttribute('aria-hidden', 'true')

	probe.style.cssText =
		'position:fixed;inset:0;visibility:hidden;pointer-events:none;contain:strict'

	for (const height of ['100svh', '100dvh', '100lvh', '0']) {
		probe.appendChild(document.createElement('div')).style.cssText =
			`position:absolute;height:${height};padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)`
	}

	return probe
}

/** The heights of the viewport now, measured with `probe`. */
export function readViewport(probe: HTMLElement): ViewportReading {
	const visual = window.visualViewport

	const [svh, dvh, lvh, safe] = Array.from(probe.children, (child) => {
		const { height, paddingTop, paddingBottom } = getComputedStyle(child)

		return [height, paddingTop, paddingBottom].map((value) =>
			Math.round(Number.parseFloat(value) || 0),
		)
	})

	return {
		window: window.innerHeight,
		visual: {
			height: Math.round(visual?.height ?? 0),
			offsetTop: Math.round(visual?.offsetTop ?? 0),
		},
		svh: svh?.[0] ?? 0,
		dvh: dvh?.[0] ?? 0,
		lvh: lvh?.[0] ?? 0,
		safe: { top: safe?.[1] ?? 0, bottom: safe?.[2] ?? 0 },
	}
}

/** A reading as the text of a console line. */
export function formatViewport({
	window: inner,
	visual,
	svh,
	dvh,
	lvh,
	safe,
}: ViewportReading): string {
	return `window ${inner} visual ${visual.height}+${visual.offsetTop} svh ${svh} dvh ${dvh} lvh ${lvh} safe ${safe.top}/${safe.bottom}`
}

/**
 * Writes a reading at the start, for each resize of the window or of the
 * visual viewport, one time for each frame, when an overlay opens, and when
 * the last open overlay closes. It returns the function that stops. The probe
 * stays in the page while it runs, so a reading lays out only what a resize
 * changed.
 */
export function watchViewport(): () => void {
	const probe = document.body.appendChild(createProbe())

	const log = (cause: string) =>
		console.debug(`[viewport] ${cause} ${formatViewport(readViewport(probe))}`)

	let frame = 0

	const resize = () => {
		frame ||= requestAnimationFrame(() => {
			frame = 0

			log('resize')
		})
	}

	log('load')

	window.addEventListener('resize', resize)

	window.visualViewport?.addEventListener('resize', resize)

	// The same function for each signal. The signal keeps these functions in a
	// set, so the last close writes one line, not one line for each overlay
	// that opened.
	const close = () => log('overlay closes')

	const unsubscribe = subscribeOverlaySignal(() => {
		log('overlay opens')

		return close
	})

	return () => {
		cancelAnimationFrame(frame)

		window.removeEventListener('resize', resize)

		window.visualViewport?.removeEventListener('resize', resize)

		unsubscribe()

		probe.remove()
	}
}
