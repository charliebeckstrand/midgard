'use client'

import { useEffect, useState } from 'react'
import type { Position } from './place-coordinates'
import { roundPosition } from './place-coordinates'

/** What the reader sees when the browser does not let the app read the location. */
const BLOCKED = 'Location is blocked. Allow it for this site in your browser settings.'

/** What the reader sees when the device does not find its location. */
const NOT_FOUND = 'Your location was not found. Try again.'

/**
 * The options of a request. The nearest places need an exact position. A
 * position of the last minute is still where the reader is. The time limit
 * starts after the reader answers the prompt of the browser.
 */
const OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 60_000, timeout: 10_000 }

/** The request for the location, and its state. */
type MyLocation = {
	/**
	 * Whether to offer the request. It is `false` while the browser blocks the
	 * location for the site. After a call of `locate` it stays `true`, so the
	 * button that the reader pressed keeps its place and its focus, and `problem`
	 * says how to allow the location.
	 */
	offered: boolean
	/** Asks the browser for the location. `onFound` gets it. */
	locate: (onFound: (position: Position) => void) => void
	/** Whether a request waits for its answer. */
	locating: boolean
	/** Why the last request gave no location, or `undefined`. */
	problem: string | undefined
}

/**
 * Whether the browser blocks the location for the site. The query asks the reader
 * nothing. The value is `false` until the browser answers, and where it has no
 * answer.
 *
 * @remarks Safari hides a block, because a site could learn it with no question
 * to the reader. It answers `denied` only after a refused request in the same
 * page load, and an older version never does. It can also give no `change`
 * event, so a new state then shows at the next open of the form.
 */
function useLocationBlocked(): boolean {
	const [blocked, setBlocked] = useState(false)

	useEffect(() => {
		const controller = new AbortController()

		const { signal } = controller

		// jsdom has no `permissions`.
		navigator.permissions?.query({ name: 'geolocation' }).then(
			(status) => {
				if (signal.aborted) return

				const read = () => setBlocked(status.state === 'denied')

				read()

				status.addEventListener('change', read, { signal })
			},
			() => {},
		)

		return () => controller.abort()
	}, [])

	return blocked
}

/**
 * Reads the location of the reader once for each call of `locate`. The browser
 * asks the reader for the permission at the first call, so nothing reads the
 * location before the reader asks for it.
 */
export function useMyLocation(): MyLocation {
	const [locating, setLocating] = useState(false)

	const [problem, setProblem] = useState<string>()

	const [asked, setAsked] = useState(false)

	const blocked = useLocationBlocked()

	function locate(onFound: (position: Position) => void) {
		setAsked(true)

		setLocating(true)

		setProblem(undefined)

		navigator.geolocation.getCurrentPosition(
			({ coords }) => {
				setLocating(false)

				onFound(roundPosition(coords))
			},
			(error) => {
				setLocating(false)

				setProblem(error.code === error.PERMISSION_DENIED ? BLOCKED : NOT_FOUND)
			},
			OPTIONS,
		)
	}

	return { offered: asked || !blocked, locate, locating, problem }
}
