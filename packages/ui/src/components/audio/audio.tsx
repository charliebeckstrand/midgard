'use client'

import { Pause, Play } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useRef } from 'react'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/audio'
import { clamp } from '../../utilities/clamp'
import { noop } from '../../utilities/noop'
import { IconButton } from '../icon-button'
import { Slider } from '../slider'
import { formatClock } from './audio-clock'
import { audioMessages } from './audio-messages'
import { useAudioState } from './use-audio-state'

// The least time, in seconds, that a change of the seek bar with no pointer
// moves the audio. Examples are an arrow key and the step of a screen reader.
const KEY_STEP = 1

// The number of points of the grid of the seek bar for each second. A pointer
// lands on these points, so a fine grid lets a press start at any word.
const POINTS_PER_SECOND = 100

/**
 * Props for {@link Audio}: the attributes of an `<audio>` element except
 * `controls`, because the player draws its own controls.
 */
export type AudioProps = Omit<ComponentProps<'audio'>, 'controls' | 'aria-label'> & {
	/**
	 * The name of the group of the controls.
	 * @defaultValue `'Audio player'`, in the language of the reader.
	 */
	'aria-label'?: string
}

/**
 * An audio player with a play button, a seek bar, and the time. The row fills
 * its container.
 *
 * @remarks The player draws its controls around a hidden `<audio>` element.
 * `className`, `style`, `hidden`, and `aria-label` go on the group of the
 * controls. The ref and each other prop, such as `src`, `preload`, the media
 * events, and a `<track>` child, go on the `<audio>` element. Thus a part that
 * reads the element, such as the `media` of a `Highlight`, takes the same ref.
 *
 * The group is a `<fieldset>` with no legend. It has the name "Audio player",
 * or the `aria-label` of the caller. The play button is a toggle with the
 * fixed name "Play", and it is pressed while the audio plays. A play that the
 * browser refuses leaves the audio paused, so the button stays up.
 *
 * The seek bar is a `Slider` named "Seek", so the arrow keys, Page Up, Page
 * Down, Home, and End move the audio. A pointer moves it to the hundredth of a
 * second, so a press can start at any word. An arrow key, or the step of a
 * screen reader, moves it by one second. The grid of the seek bar divides the length of the audio, so End
 * reaches the end. Its value text
 * gives the time and the length, such as "0:42 of 1:30". The times show hours
 * only when the length has them.
 *
 * The seek bar is read-only while the browser does not know the length.
 * Examples are an audio before its metadata loads, and a live stream. It
 * stays read-only and not disabled, so it keeps the focus when the `src`
 * changes. The length then shows as 0:00.
 */
export function Audio({
	className,
	style,
	hidden,
	'aria-label': ariaLabel,
	ref,
	...props
}: AudioProps) {
	const intl = useIntl()

	const media = useRef<HTMLAudioElement>(null)

	const setRef = useComposedRefs(media, ref)

	const { paused, time, duration, show } = useAudioState(media)

	const known = Number.isFinite(duration) && duration > 0

	const length = known ? duration : 0

	// The time takes the hours when the length has them, so the two line up.
	const clock = (seconds: number) => formatClock(intl, seconds, length >= 3600)

	const seek = (value: number) => {
		const element = media.current

		if (!element) return

		element.currentTime = value

		show(value)
	}

	// Whether a pointer holds the thumb of the seek bar.
	const dragging = useRef(false)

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
			aria-label={ariaLabel ?? intl.formatMessage(audioMessages.player)}
			hidden={hidden}
			style={style}
			className={cn(k.base, className)}
			data-slot="audio"
		>
			{/* With no `controls`, the browser does not render the element. */}
			<audio {...props} ref={setRef} />
			<IconButton
				aria-label={intl.formatMessage(audioMessages.play)}
				icon={Play}
				pressedIcon={Pause}
				pressed={!paused}
				onPressedChange={(play) => {
					const element = media.current

					if (!element) return

					// The button follows the events of the element, so a refused play
					// needs no handling here.
					if (play) element.play().catch(noop)
					else element.pause()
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
				}}
				onDragEnd={() => {
					dragging.current = false
				}}
				readOnly={!known}
				getValueText={(value) =>
					intl.formatMessage(audioMessages.position, {
						time: clock(value),
						duration: clock(length),
					})
				}
			/>
			<span className={cn(k.time)}>
				{clock(time)} / {clock(length)}
			</span>
		</fieldset>
	)
}
