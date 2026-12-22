'use client'

import { useEffect, useState } from 'react'
import { useAnimationFrame } from '../../hooks/use-animation-frame'
import type { AudioPlayback } from './audio-playback'

// The events after which the play state, the time, or the length can differ.
// At its end, the playback is paused and fires `pause`, so `ended` adds nothing.
const EVENTS = ['play', 'pause', 'durationchange', 'loadedmetadata', 'seeked', 'emptied'] as const

/** The state of the playback that the player shows. @internal */
export type AudioState = {
	/** Whether the audio is paused. */
	paused: boolean
	/** The time of the audio, in seconds. */
	time: number
	/** The length of the audio in seconds, or `NaN` before it is decoded. */
	duration: number
	/** Whether the last load of the audio failed. */
	failed: boolean
}

const INITIAL: AudioState = { paused: true, time: 0, duration: Number.NaN, failed: false }

/**
 * The state of `playback`, and `show`, which shows a new time before the
 * playback reports it.
 *
 * @remarks The hook reads the playback when the effect runs, and after each
 * event that can change the state. While the audio plays, the time moves each
 * frame, so the hook also reads the playback once each frame.
 * @internal
 */
export function useAudioState(playback: AudioPlayback) {
	const [state, setState] = useState(INITIAL)

	const frame = useAnimationFrame()

	useEffect(() => {
		// While the audio plays, the hook reads the time each frame, so the thumb
		// moves smoothly.
		const tick = () => {
			setState(({ failed }) => ({
				paused: playback.paused,
				time: playback.currentTime,
				duration: playback.duration,
				failed,
			}))

			if (!playback.paused) frame.set(tick)
		}

		// Each load fires `emptied` first, so a new load takes the failure away.
		const setFailed = (failed: boolean) => () => setState((current) => ({ ...current, failed }))

		const fail = setFailed(true)

		const clear = setFailed(false)

		tick()

		for (const type of EVENTS) playback.addEventListener(type, tick)

		playback.addEventListener('error', fail)

		playback.addEventListener('emptied', clear)

		return () => {
			frame.clear()

			for (const type of EVENTS) playback.removeEventListener(type, tick)

			playback.removeEventListener('error', fail)

			playback.removeEventListener('emptied', clear)
		}
	}, [playback, frame])

	// A seek shows its time at once, before the playback fires `seeked`. Thus a
	// drag of the seek bar does not snap back for a frame.
	const show = (time: number) => setState((current) => ({ ...current, time }))

	return { ...state, show }
}
