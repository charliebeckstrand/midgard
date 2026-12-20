'use client'

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// The events after which the play state, the time, or the length can differ.
// At its end, a media is paused and fires `pause`, so `ended` adds nothing.
const EVENTS = [
	'play',
	'pause',
	'timeupdate',
	'durationchange',
	'loadedmetadata',
	'seeked',
	'emptied',
] as const

/** The state of an audio element that the player shows. @internal */
export type AudioState = {
	/** Whether the audio is paused. */
	paused: boolean
	/** The time of the audio, in seconds. */
	time: number
	/** The length of the audio in seconds, or `NaN` before the browser knows it. */
	duration: number
}

const INITIAL: AudioState = { paused: true, time: 0, duration: Number.NaN }

/** Whether two states are the same. `NaN` equals `NaN`. */
function sameState(a: AudioState, b: AudioState): boolean {
	return a.paused === b.paused && Object.is(a.time, b.time) && Object.is(a.duration, b.duration)
}

/**
 * The state of the audio element in `media`, and `seek`, which moves the audio
 * to a time.
 *
 * @remarks The hook reads the element when the effect runs, so an audio that
 * loaded before then shows its length. After that, it reads the element after
 * each event that can change the state. `timeupdate` fires a few times each
 * second, which is enough for a seek bar. `seek` shows the new time at once,
 * before the element seeks. The element must be in the ref when the effect
 * runs, so render it in the same commit as the caller.
 * @internal
 */
export function useAudioState(media: RefObject<HTMLAudioElement | null>) {
	const [state, setState] = useState(INITIAL)

	useEffect(() => {
		const element = media.current

		if (!element) return

		const read = () => {
			const next = {
				paused: element.paused,
				time: element.currentTime,
				duration: element.duration,
			}

			setState((current) => (sameState(current, next) ? current : next))
		}

		read()

		for (const type of EVENTS) element.addEventListener(type, read)

		return () => {
			for (const type of EVENTS) element.removeEventListener(type, read)
		}
	}, [media])

	const seek = (time: number) => {
		const element = media.current

		if (!element) return

		element.currentTime = time

		setState((current) => ({ ...current, time }))
	}

	return { ...state, seek }
}
