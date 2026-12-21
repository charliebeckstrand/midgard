'use client'

import type { RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useAnimationFrame } from '../../hooks/use-animation-frame'
import { activeCue } from './highlight-words'
import type { HighlightMedia, HighlightWord } from './types'

// The events after which the time of a paused media can differ. At its end, a
// media is paused and fires `pause`, so `ended` adds nothing.
const READ = ['pause', 'seeked', 'timeupdate', 'loadedmetadata'] as const

// The events after which the media plays.
const PLAY = ['play', 'playing'] as const

/** The cue that the media speaks, and the start and the stop of the read-along. @internal */
export type HighlightClock = {
	/** The index of the cue that the media speaks now, or -1. */
	active: number
	/** Starts the read-along, so the next read lights the word at the time. */
	start: () => void
	/** Stops the read-along, so no word lights until it starts again. */
	stop: () => void
}

/**
 * The index of the cue that `media` speaks now ({@link activeCue}).
 *
 * @remarks `timeupdate` fires only a few times each second, which is slower
 * than words. Thus, while the media plays, the hook reads the time once each
 * frame. While the media is paused, it reads the time after each event that can
 * move it, such as a seek. The read-along starts when the media plays, when it
 * is past its start, or at {@link HighlightClock.start}. No word lights before
 * it starts, or after {@link HighlightClock.stop}. A new source of the media
 * (`emptied`) stops it. The element must be in the
 * ref when the effect runs, so render the media element in the same commit as
 * the caller.
 * @internal
 */
export function useHighlightClock(
	media: RefObject<HighlightMedia | null>,
	cues: readonly HighlightWord[],
): HighlightClock {
	const [active, setActive] = useState(-1)

	const frame = useAnimationFrame()

	// Whether the read-along started. A paused media at its start has not begun
	// to speak, so the first word does not light before the reader plays it or
	// presses a word. The controls write the ref outside the effect.
	const started = useRef(false)

	useEffect(() => {
		const element = media.current

		if (!element) return

		// New cues start from the media, as at the first read.
		started.current = !element.paused || element.currentTime > 0

		const read = () => {
			if (!element.paused || element.currentTime > 0) started.current = true

			setActive(started.current ? activeCue(cues, element.currentTime) : -1)
		}

		const tick = () => {
			read()

			if (!element.paused) frame.set(tick)
		}

		const play = () => frame.set(tick)

		// A new source starts at its start and has not begun to speak, as at the
		// first read.
		const empty = () => {
			started.current = false

			read()
		}

		// One signal removes each listener.
		const listeners = new AbortController()

		const { signal } = listeners

		for (const type of READ) element.addEventListener(type, read, { signal })

		for (const type of PLAY) element.addEventListener(type, play, { signal })

		element.addEventListener('emptied', empty, { signal })

		if (element.paused) read()
		else play()

		return () => {
			listeners.abort()

			frame.clear()
		}
	}, [media, cues, frame])

	// The controls keep one identity, so a caller can list them in an effect.
	const [controls] = useState(() => ({
		start: () => {
			started.current = true
		},
		stop: () => {
			started.current = false

			setActive(-1)
		},
	}))

	return { active, ...controls }
}
