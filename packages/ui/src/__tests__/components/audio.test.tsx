import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Audio } from '../../components/audio'
import { act, fireEvent, getSlot, renderUI, screen, setupUser } from '../helpers'

/** Sets the state of `audio` that jsdom does not keep, and fires `type` as the browser does. */
function media(
	audio: HTMLAudioElement,
	state: Partial<Record<'paused' | 'currentTime' | 'duration', number | boolean>>,
	type: string,
) {
	for (const [key, value] of Object.entries(state)) {
		Object.defineProperty(audio, key, { value, configurable: true, writable: true })
	}

	act(() => {
		audio.dispatchEvent(new Event(type))
	})
}

function renderAudio(props: Parameters<typeof Audio>[0] = {}) {
	const ref = createRef<HTMLAudioElement>()

	const view = renderUI(<Audio ref={ref} src="/story.m4a" {...props} />)

	const audio = ref.current as HTMLAudioElement

	return {
		...view,
		audio,
		play: screen.getByRole('button', { name: 'Play', hidden: true }),
		seek: screen.getByRole('slider', { name: 'Seek', hidden: true }) as HTMLInputElement,
	}
}

describe('Audio', () => {
	it('draws a named group of controls around a hidden audio element that takes the ref and the media props', () => {
		const { container, audio, play, seek } = renderAudio({
			className: 'mt-4',
			style: { color: 'red' },
			preload: 'metadata',
		})

		const group = screen.getByRole('group', { name: 'Audio player' })

		expect(getSlot(container, 'audio')).toBe(group)

		expect(group).toHaveClass('mt-4')

		expect(group).toHaveStyle({ color: 'rgb(255, 0, 0)' })

		expect(audio).not.toHaveAttribute('style')

		expect(audio.parentElement).toBe(group)

		expect(audio).toHaveAttribute('src', '/story.m4a')

		expect(audio).toHaveAttribute('preload', 'metadata')

		expect(audio).not.toHaveAttribute('controls')

		expect(play).toBeUnpressed()

		// The length is not known yet.
		expect(seek).toHaveAttribute('aria-readonly', 'true')

		expect(group).toHaveTextContent('0:00 / 0:00')
	})

	it('hides the group, not the audio element, with hidden', () => {
		const { container, audio } = renderAudio({ hidden: true })

		expect(getSlot(container, 'audio')).toHaveAttribute('hidden')

		expect(audio).not.toHaveAttribute('hidden')
	})

	it('takes the name of the group from aria-label', () => {
		renderAudio({ 'aria-label': 'The story' })

		expect(screen.getByRole('group', { name: 'The story' })).toBeInTheDocument()
	})

	it('shows the length of an audio that loaded before the player mounted', () => {
		vi.spyOn(HTMLMediaElement.prototype, 'duration', 'get').mockReturnValue(90)

		const { seek } = renderAudio()

		expect(seek).not.toHaveAttribute('aria-readonly')

		expect(seek).toHaveAttribute('max', '90')

		expect(screen.getByRole('group')).toHaveTextContent('0:00 / 1:30')
	})

	it('plays and pauses the audio, and the toggle follows the element', async () => {
		const user = setupUser()

		const { audio, play } = renderAudio()

		const start = vi.spyOn(audio, 'play').mockResolvedValue(undefined)

		const stop = vi.spyOn(audio, 'pause').mockReturnValue(undefined)

		await user.click(play)

		expect(start).toHaveBeenCalledOnce()

		// The toggle waits for the element to play.
		expect(play).toBeUnpressed()

		media(audio, { paused: false }, 'play')

		expect(play).toBePressed()

		await user.click(play)

		expect(stop).toHaveBeenCalledOnce()

		media(audio, { paused: true }, 'pause')

		expect(play).toBeUnpressed()
	})

	it('leaves the toggle up when the browser refuses to play', async () => {
		const user = setupUser()

		const { audio, play } = renderAudio()

		const refusal = Promise.reject(new DOMException('Not allowed', 'NotAllowedError'))

		vi.spyOn(audio, 'play').mockReturnValue(refusal)

		await user.click(play)

		await expect(refusal).rejects.toThrow('Not allowed')

		expect(play).toBeUnpressed()
	})

	it('follows the time of the audio while it plays', () => {
		const { audio, seek } = renderAudio()

		media(audio, { duration: 90 }, 'loadedmetadata')

		media(audio, { currentTime: 42 }, 'timeupdate')

		expect(seek).toHaveValue('42')

		expect(seek).toHaveAttribute('aria-valuetext', '0:42 of 1:30')

		expect(screen.getByRole('group')).toHaveTextContent('0:42 / 1:30')
	})

	it('moves the audio to the time of the seek bar', () => {
		const { audio, seek } = renderAudio()

		media(audio, { duration: 90 }, 'loadedmetadata')

		fireEvent.change(seek, { target: { value: '30' } })

		expect(audio.currentTime).toBe(30)

		expect(seek).toHaveAttribute('aria-valuetext', '0:30 of 1:30')
	})

	it('divides the length into steps of about one second, so the last step is the end', () => {
		const { audio, seek } = renderAudio()

		media(audio, { duration: 21.4 }, 'loadedmetadata')

		expect(Number(seek.step)).toBeCloseTo(21.4 / 21)

		fireEvent.change(seek, { target: { value: '21.4' } })

		expect(audio.currentTime).toBeCloseTo(21.4)
	})

	it('makes one step of an audio shorter than half a second', () => {
		const { audio, seek } = renderAudio()

		media(audio, { duration: 0.3 }, 'loadedmetadata')

		expect(Number(seek.step)).toBeCloseTo(0.3)
	})

	it('shows the hours of a long audio', () => {
		const { audio } = renderAudio()

		media(audio, { duration: 3725, currentTime: 65 }, 'loadedmetadata')

		expect(screen.getByRole('group')).toHaveTextContent('0:01:05 / 1:02:05')
	})

	it('follows a length that changes, such as a stream that learns its end', () => {
		const { audio } = renderAudio()

		media(audio, { duration: 60 }, 'loadedmetadata')

		media(audio, { duration: 90 }, 'durationchange')

		expect(screen.getByRole('group')).toHaveTextContent('0:00 / 1:30')
	})

	it('keeps the focus on the seek bar when a new source empties the audio', async () => {
		const user = setupUser()

		const { audio, seek } = renderAudio()

		media(audio, { duration: 90 }, 'loadedmetadata')

		await user.tab()

		await user.tab()

		expect(seek).toHaveFocus()

		media(audio, { duration: Number.NaN, currentTime: 0 }, 'emptied')

		expect(seek).toHaveFocus()

		expect(seek).toHaveAttribute('aria-readonly', 'true')

		expect(screen.getByRole('group')).toHaveTextContent('0:00 / 0:00')
	})
})
