'use client'

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { useAnimationFrame } from '../../hooks/use-animation-frame'
import { activeCue } from './highlight-words'
import type { HighlightWord } from './types'

// The events after which the time of a paused media can differ. At its end, a
// media is paused and fires `pause`, so `ended` adds nothing. A seek has its
// own handler, because it starts the read-along.
const READ = ['pause', 'timeupdate', 'loadedmetadata'] as const

// The events after which the media plays.
const PLAY = ['play', 'playing'] as const

/**
 * The index of the cue that `media` speaks now ({@link activeCue}).
 *
 * @remarks `timeupdate` fires only a few times each second, which is slower
 * than words. Thus, while the media plays, the hook reads the time once each
 * frame. While the media is paused, it reads the time after each event that can
 * move it, such as a seek. No word lights before the media plays or seeks for
 * the first time, unless it is past its start. The element must be in the ref
 * when the effect runs, so render the media element in the same commit as the
 * caller.
 * @internal
 */
export function useHighlightClock(
	media: RefObject<HTMLMediaElement | null>,
	cues: readonly HighlightWord[],
): number {
	const [active, setActive] = useState(-1)

	const frame = useAnimationFrame()

	useEffect(() => {
		const element = media.current

		if (!element) return

		// A paused media at its start has not begun to speak, so the first word
		// does not light before the reader plays or seeks it, such as with a
		// press on the first word.
		let started = !element.paused || element.currentTime > 0

		const read = () => setActive(started ? activeCue(cues, element.currentTime) : -1)

		const seek = () => {
			started = true

			read()
		}

		const tick = () => {
			read()

			if (!element.paused) frame.set(tick)
		}

		const play = () => {
			started = true

			frame.set(tick)
		}

		for (const type of READ) element.addEventListener(type, read)

		for (const type of PLAY) element.addEventListener(type, play)

		element.addEventListener('seeked', seek)

		if (element.paused) read()
		else play()

		return () => {
			for (const type of READ) element.removeEventListener(type, read)

			for (const type of PLAY) element.removeEventListener(type, play)

			element.removeEventListener('seeked', seek)

			frame.clear()
		}
	}, [media, cues, frame])

	return active
}
