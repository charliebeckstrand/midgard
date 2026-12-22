'use client'

import { Pause, Play } from 'lucide-react'
import type { ComponentProps, Ref } from 'react'
import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/audio'
import { clamp } from '../../utilities/clamp'
import { noop } from '../../utilities/noop'
import { IconButton } from '../icon-button'
import { Slider } from '../slider'
import { formatClock } from './audio-clock'
import { audioMessages } from './audio-messages'
import { AudioPlayback } from './audio-playback'
import { useAudioState } from './use-audio-state'

// The least time, in seconds, that a change of the seek bar with no pointer
// moves the audio. Examples are an arrow key and the step of a screen reader.
const KEY_STEP = 1

// The number of points of the grid of the seek bar for each second. A pointer
// lands on these points, so a fine grid lets a press start at any word.
const POINTS_PER_SECOND = 100

/** Moves `playback` to `time`. */
function moveTo(playback: AudioPlayback, time: number) {
	playback.currentTime = time
}

/**
 * Props for {@link Audio}: the attributes of the `<fieldset>` that groups the
 * controls, and the `src` of the audio.
 */
export type AudioProps = Omit<
	ComponentProps<'fieldset'>,
	'children' | 'form' | 'name' | 'ref' | 'aria-label'
> & {
	/** The address of the audio. A `src` from another origin needs CORS. */
	src?: string
	/**
	 * The name of the group of the controls.
	 * @defaultValue `'Audio player'`, in the language of the reader.
	 */
	'aria-label'?: string
	/**
	 * Takes the {@link AudioPlayback} of the player. A part that reads the time
	 * of the audio, such as the `media` of a `Highlight`, takes the same ref.
	 */
	ref?: Ref<AudioPlayback>
}

/**
 * An audio player with a play button, a seek bar, and the time. The row fills
 * its container.
 *
 * @remarks The player plays the audio through Web Audio ({@link AudioPlayback}),
 * so its time is the time of the sound that the reader hears. It fetches and
 * decodes all of the audio when `src` changes. The ref takes the playback, and
 * each other prop goes on the group of the controls. A play pauses each other
 * `Audio` and `HighlightSpeech` of the page, so one sounds at a time.
 *
 * The group is a `<fieldset>` with no legend. It has the name "Audio player",
 * or the `aria-label` of the caller. `disabled` disables each control of the
 * group, as on each `<fieldset>`. The play button is a toggle with the
 * fixed name "Play", and it is pressed while the audio plays. A play that
 * cannot start, such as for an audio that did not load, leaves the audio
 * paused, so the button comes up.
 *
 * The seek bar is a `Slider` named "Seek", so the arrow keys, Page Up, Page
 * Down, Home, and End move the audio. A pointer moves it to the hundredth of a
 * second, so a press can start at any word. An arrow key, or the step of a
 * screen reader, moves it by one second. While a pointer drags the thumb, the
 * audio is paused, and it plays on from the new time after the drag if it
 * played before. The grid of the seek bar divides the length of the audio, so
 * End reaches the end. Its value text gives the time and the length, such as "0:42 of 1:30". The times show hours only when the
 * length has them.
 *
 * The seek bar is read-only until the audio is decoded. It stays read-only and
 * not disabled, so it keeps the focus when the `src` changes. The length then
 * shows as 0:00.
 *
 * When the audio does not load, the message "Couldn't load this audio" takes the
 * place of the time, and a screen reader speaks it. It goes when `src` changes.
 */
export function Audio({ src, className, 'aria-label': ariaLabel, ref, ...props }: AudioProps) {
	const intl = useIntl()

	const [playback] = useState(() => new AudioPlayback())

	useImperativeHandle(ref, () => playback, [playback])

	// A new `src` stops the audio and loads the new one. The unmount stops the
	// audio and closes its context.
	useEffect(() => {
		if (src) playback.load(src)

		return () => playback.dispose()
	}, [playback, src])

	const { paused, time, duration, failed, show } = useAudioState(playback)

	const known = Number.isFinite(duration) && duration > 0

	const length = known ? duration : 0

	// The time takes the hours when the length has them, so the two line up.
	const clock = (seconds: number) => formatClock(intl, seconds, length >= 3600)

	const seek = (value: number) => {
		moveTo(playback, value)

		show(value)
	}

	// Whether a pointer holds the thumb of the seek bar.
	const dragging = useRef(false)

	// Whether the audio played when the drag started, so it plays after the drag.
	const resume = useRef(false)

	// A pointer moves the audio to the point of the grid that it presses. The
	// grid is a hundredth of a second, so a change with no pointer, such as an
	// arrow key or the step of a screen reader, moves at least `KEY_STEP` in its
	// direction. A change of 1 s or more keeps its value, such as Page Up on a
	// long audio, and the clamp keeps Home and End at the edges.
	const change = (value: number) => {
		const delta = value - time

		if (dragging.current || Math.abs(delta) >= KEY_STEP) seek(value)
		else seek(clamp(time + Math.sign(delta) * KEY_STEP, 0, length))
	}

	return (
		<fieldset
			{...props}
			aria-label={ariaLabel ?? intl.formatMessage(audioMessages.player)}
			className={cn(k.base, className)}
			data-slot="audio"
		>
			<IconButton
				aria-label={intl.formatMessage(audioMessages.play)}
				icon={Play}
				pressedIcon={Pause}
				pressed={!paused}
				onPressedChange={(play) => {
					// The button follows the events of the playback, so a play that
					// cannot start needs no handling here.
					if (play) playback.play().catch(noop)
					else playback.pause()
				}}
			/>
			<Slider
				aria-label={intl.formatMessage(audioMessages.seek)}
				className={k.seek}
				min={0}
				max={length}
				step={known ? length / Math.max(1, Math.round(length * POINTS_PER_SECOND)) : 1}
				value={time}
				onValueChange={change}
				onDragStart={() => {
					dragging.current = true

					// The audio stays silent while the reader drags, and plays on
					// from the new time after the drag.
					resume.current = !playback.paused

					playback.pause()
				}}
				onDragEnd={() => {
					dragging.current = false

					// A drag to the end leaves the audio paused at its end, so it does not play
					// again from the start.
					if (resume.current && playback.currentTime < playback.duration) {
						playback.play().catch(noop)
					}

					resume.current = false
				}}
				readOnly={!known}
				getValueText={(value) =>
					intl.formatMessage(audioMessages.position, {
						time: clock(value),
						duration: clock(length),
					})
				}
			/>
			{failed ? (
				// A screen reader speaks the alert when it mounts.
				<span role="alert" className={cn(k.failed)}>
					{intl.formatMessage(audioMessages.loadFailed)}
				</span>
			) : (
				<span className={cn(k.time)}>
					{clock(time)} / {clock(length)}
				</span>
			)}
		</fieldset>
	)
}
