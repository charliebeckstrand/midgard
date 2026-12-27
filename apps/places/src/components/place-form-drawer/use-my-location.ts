'use client'

import { useState } from 'react'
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
	/** Asks the browser for the location. `onFound` gets it. */
	locate: (onFound: (position: Position) => void) => void
	/** Whether a request waits for its answer. */
	locating: boolean
	/** Why the last request gave no location, or `undefined`. */
	problem: string | undefined
}

/**
 * Reads the location of the reader once for each call of `locate`. The browser
 * asks the reader for the permission at the first call, so nothing reads the
 * location before the reader asks for it.
 */
export function useMyLocation(): MyLocation {
	const [locating, setLocating] = useState(false)

	const [problem, setProblem] = useState<string>()

	function locate(onFound: (position: Position) => void) {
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

	return { locate, locating, problem }
}
