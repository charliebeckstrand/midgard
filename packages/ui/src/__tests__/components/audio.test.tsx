import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { AudioPlayback } from '../../components/audio'
import { Audio } from '../../components/audio'
import {
	act,
	fireEvent,
	frames,
	getSlot,
	holdPointer,
	renderUI,
	screen,
	setupUser,
} from '../helpers'
import type { StubWebAudio } from '../helpers/stub-web-audio'
import { stubWebAudio } from '../helpers/stub-web-audio'

/** Waits until the fetch, the decode, and each play that waits for them are done. */
function settle() {
	return act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))
}

/** Moves `playback` to `time`, as a seek of another part does. */
function moveTo(playback: AudioPlayback, time: number) {
	act(() => {
		playback.currentTime = time
	})
}

async function renderAudio(props: Parameters<typeof Audio>[0] = {}, duration = 90) {
	const audio = stubWebAudio(duration)

	const ref = createRef<AudioPlayback>()

	const view = renderUI(<Audio ref={ref} src="/story.m4a" {...props} />)

	await settle()

	return {
		...view,
		audio,
		playback: ref.current as AudioPlayback,
		play: screen.getByRole('button', { name: 'Play', hidden: true }),
		seek: screen.getByRole('slider', { name: 'Seek', hidden: true }) as HTMLInputElement,
	}
}

describe('Audio', () => {
	it('draws a named group of controls that takes the props, and gives the playback to the ref', async () => {
		const { container, playback, play, seek } = await renderAudio({
			className: 'mt-4',
			style: { color: 'red' },
		})

		const group = screen.getByRole('group', { name: 'Audio player' })

		expect(getSlot(container, 'audio')).toBe(group)

		expect(group).toHaveClass('mt-4')

		expect(group).toHaveStyle({ color: 'rgb(255, 0, 0)' })

		expect(container.querySelector('audio')).toBeNull()

		expect(fetch).toHaveBeenCalledWith('/story.m4a', expect.anything())

		expect(playback.duration).toBe(90)

		expect(play).toBeUnpressed()

		expect(seek).toHaveAttribute('max', '90')

		expect(group).toHaveTextContent('0:00 / 1:30')
	})

	it('keeps the seek bar read-only until the audio is decoded', async () => {
		stubWebAudio(90)

		renderUI(<Audio src="/story.m4a" />)

		const seek = screen.getByRole('slider', { name: 'Seek' })

		expect(seek).toHaveAttribute('aria-readonly', 'true')

		expect(screen.getByRole('group')).toHaveTextContent('0:00 / 0:00')

		await settle()

		expect(seek).not.toHaveAttribute('aria-readonly')
	})

	it('hides the group with hidden', async () => {
		const { container } = await renderAudio({ hidden: true })

		expect(getSlot(container, 'audio')).toHaveAttribute('hidden')
	})

	it('disables each control with disabled', async () => {
		const { play, seek } = await renderAudio({ disabled: true })

		expect(play).toBeDisabled()

		expect(seek).toBeDisabled()
	})

	it('takes the name of the group from aria-label', async () => {
		await renderAudio({ 'aria-label': 'The story' })

		expect(screen.getByRole('group', { name: 'The story' })).toBeInTheDocument()
	})

	it('plays and pauses the audio through a source at its time', async () => {
		const user = setupUser()

		const { audio, playback, play } = await renderAudio()

		audio.setTime(5)

		await user.click(play)

		await settle()

		expect(play).toBePressed()

		expect(playback.paused).toBe(false)

		expect(audio.sources).toHaveLength(1)

		expect(audio.sources[0]?.started).toEqual({ when: 5, offset: 0 })

		audio.setTime(7)

		await user.click(play)

		expect(play).toBeUnpressed()

		expect(audio.sources[0]?.stopped).toBe(true)

		expect(playback.currentTime).toBeCloseTo(2)
	})

	it('pauses another Audio of the page that plays when it plays', async () => {
		stubWebAudio(90)

		const first = createRef<AudioPlayback>()

		const second = createRef<AudioPlayback>()

		renderUI(
			<>
				<Audio ref={first} src="/one.m4a" />
				<Audio ref={second} src="/two.m4a" />
			</>,
		)

		await settle()

		await act(() => (first.current as AudioPlayback).play())

		await act(() => (second.current as AudioPlayback).play())

		expect(first.current?.paused).toBe(true)

		expect(second.current?.paused).toBe(false)

		// The paused audio stays paused when the other pauses.
		act(() => second.current?.pause())

		expect(first.current?.paused).toBe(true)
	})

	it('makes no audio context before the first play, and starts the source inside the play of the gesture', async () => {
		const { audio, playback } = await renderAudio()

		expect(audio.made).toBe(0)

		expect(audio.sources).toHaveLength(0)

		let start = Promise.resolve()

		act(() => {
			start = playback.play()
		})

		// iOS plays only a source that the gesture starts, before any wait.
		expect(audio.made).toBe(1)

		expect(audio.sources).toHaveLength(1)

		await act(() => start)

		act(() => playback.pause())

		await act(() => playback.play())

		// The next play keeps the context of the first.
		expect(audio.made).toBe(1)
	})

	it('suspends its audio context at a pause, so other audio on the page is not affected', async () => {
		const { audio, playback } = await renderAudio()

		await act(() => playback.play())

		expect(audio.suspended).toBe(0)

		act(() => playback.pause())

		// On iOS, a running context holds the audio output of the page, and
		// speech synthesis interrupts it or is interrupted by it.
		expect(audio.suspended).toBe(1)

		expect(audio.closed).toBe(0)
	})

	it('holds the time at its start until the sound reaches the speaker', async () => {
		const { audio, playback } = await renderAudio()

		const playing = vi.fn()

		playback.addEventListener('playing', playing)

		audio.setLatency(0.3)

		audio.setTime(10)

		await act(() => playback.play())

		// The context renders the start, but the speaker plays sound from before it.
		audio.setTime(10.2)

		expect(playback.currentTime).toBe(0)

		await act(() => frames())

		expect(playing).not.toHaveBeenCalled()

		audio.setTime(10.5)

		expect(playback.currentTime).toBeCloseTo(0.2)

		await act(() => frames())

		expect(playing).toHaveBeenCalledOnce()
	})

	it('pauses at the time that the reader hears, and plays on from it', async () => {
		const { audio, playback } = await renderAudio()

		audio.setLatency(0.3)

		await act(() => playback.play())

		audio.setTime(2)

		act(() => playback.pause())

		expect(playback.currentTime).toBeCloseTo(1.7)

		audio.setTime(8)

		await act(() => playback.play())

		expect(audio.sources[1]?.started).toEqual({ when: 8, offset: expect.closeTo(1.7) })
	})

	it('starts no sound for a play that a pause ends before the audio is ready', async () => {
		const user = setupUser()

		stubWebAudio(90)

		const ref = createRef<AudioPlayback>()

		renderUI(<Audio ref={ref} src="/story.m4a" />)

		const play = screen.getByRole('button', { name: 'Play' })

		const playback = ref.current as AudioPlayback

		// The audio is still in its fetch.
		let start = Promise.resolve()

		act(() => {
			start = playback.play()
		})

		await user.click(play)

		await act(() => start)

		await settle()

		expect(play).toBeUnpressed()

		expect(playback.paused).toBe(true)

		expect(playback.currentTime).toBe(0)
	})

	it('leaves the toggle up and fires error when the audio does not decode', async () => {
		const user = setupUser()

		const audio = stubWebAudio(90)

		audio.failDecode()

		const ref = createRef<AudioPlayback>()

		const error = vi.fn()

		renderUI(<Audio ref={ref} src="/story.m4a" />)

		ref.current?.addEventListener('error', error)

		await settle()

		expect(error).toHaveBeenCalledOnce()

		const play = screen.getByRole('button', { name: 'Play' })

		await user.click(play)

		await settle()

		expect(play).toBeUnpressed()

		expect(audio.sources).toHaveLength(0)
	})

	it('rejects a play of an audio that did not decode, as a media element with no source does', async () => {
		const audio = stubWebAudio(90)

		audio.failDecode()

		const ref = createRef<AudioPlayback>()

		renderUI(<Audio ref={ref} src="/story.m4a" />)

		await settle()

		const playback = ref.current as AudioPlayback

		let start = Promise.resolve()

		act(() => {
			start = playback.play()
		})

		await act(() => expect(start).rejects.toHaveProperty('name', 'NotSupportedError'))

		expect(playback.paused).toBe(true)
	})

	it('leaves the toggle up and rejects the play when the browser refuses to resume the audio', async () => {
		const { audio, playback, play } = await renderAudio()

		audio.refuseResume()

		let start = Promise.resolve()

		act(() => {
			start = playback.play()
		})

		await act(() => expect(start).rejects.toHaveProperty('name', 'NotAllowedError'))

		expect(play).toBeUnpressed()

		expect(audio.sources[0]?.stopped).toBe(true)
	})

	it('fires error when the server does not give the audio', async () => {
		const audio = stubWebAudio(90)

		audio.failFetch(404)

		const ref = createRef<AudioPlayback>()

		const error = vi.fn()

		renderUI(<Audio ref={ref} src="/story.m4a" />)

		ref.current?.addEventListener('error', error)

		await settle()

		expect(error).toHaveBeenCalledOnce()

		expect(screen.getByRole('slider', { name: 'Seek' })).toHaveAttribute('aria-readonly', 'true')
	})

	it.for([
		{ name: 'does not decode', fail: (audio: StubWebAudio) => audio.failDecode() },
		{ name: 'does not come from the server', fail: (audio: StubWebAudio) => audio.failFetch(404) },
	])(
		'says that the audio did not load when it $name, in place of the time',
		async ({ fail }, { signal }) => {
			fail(stubWebAudio(90))

			const { rerender } = renderUI(<Audio src="/broken.m4a" />)

			const group = screen.getByRole('group', { name: 'Audio player' })

			expect(group).toHaveTextContent('0:00 / 0:00')

			expect(screen.queryByRole('alert')).toBeNull()

			await settle()

			expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load this audio")

			expect(group).not.toHaveTextContent('0:00')

			// A press on Play fires `play` and `pause`, and the message stays.
			await setupUser().click(screen.getByRole('button', { name: 'Play' }))

			await settle()

			expect(screen.getByRole('alert')).toBeInTheDocument()

			signal.throwIfAborted()

			// A new address loads, so the message goes at once.
			stubWebAudio(90)

			rerender(<Audio src="/story.m4a" />)

			expect(screen.queryByRole('alert')).toBeNull()

			await settle()

			expect(group).toHaveTextContent('0:00 / 1:30')
		},
	)

	it('sets the playback audio session before it makes the context, so the silent switch of iOS does not mute it', async () => {
		const session = { type: 'auto' }

		vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { audioSession: session }))

		stubWebAudio(90)

		const types: string[] = []

		const Stub = AudioContext

		// A change of the type after the context exists interrupts the context on iOS.
		vi.stubGlobal(
			'AudioContext',
			class extends Stub {
				constructor() {
					super()

					types.push(session.type)
				}
			},
		)

		const ref = createRef<AudioPlayback>()

		renderUI(<Audio ref={ref} src="/story.m4a" />)

		await settle()

		await act(() => ref.current?.play())

		expect(types).toEqual(['playback'])
	})

	it('never reads a time past the sample that the context renders, or past the end', async () => {
		const { audio, playback } = await renderAudio({}, 2)

		await act(() => playback.play())

		// An output time past the render time is not a time that the speaker plays.
		audio.setLatency(-0.5)

		audio.setTime(1)

		expect(playback.currentTime).toBe(1)

		audio.setLatency(0)

		audio.setTime(3)

		expect(playback.currentTime).toBe(2)
	})

	it('moves the time on between two steps of the output time, so a short word lights', async ({
		signal,
	}) => {
		const { audio, playback } = await renderAudio()

		signal.throwIfAborted()

		const now = vi.spyOn(performance, 'now').mockReturnValue(1000)

		await act(() => playback.play())

		audio.setTime(1)

		audio.holdOutput()

		expect(playback.currentTime).toBeCloseTo(1)

		// The speaker gets its next buffer later, but the sound goes on.
		now.mockReturnValue(1080)

		audio.setTime(1.2)

		expect(playback.currentTime).toBeCloseTo(1.08)

		// The time never passes the sample that the context renders.
		now.mockReturnValue(1500)

		expect(playback.currentTime).toBeCloseTo(1.2)
	})

	it('reads the output step again after a seek, so a step from before it does not lead the sound', async ({
		signal,
	}) => {
		const { audio, playback } = await renderAudio()

		signal.throwIfAborted()

		const now = vi.spyOn(performance, 'now').mockReturnValue(1000)

		audio.setLatency(0.3)

		await act(() => playback.play())

		audio.setTime(10)

		expect(playback.currentTime).toBeCloseTo(9.7)

		audio.holdOutput()

		now.mockReturnValue(5000)

		moveTo(playback, 40)

		// The first sample from 40 s is not at the speaker yet.
		audio.setTime(10.1)

		expect(playback.currentTime).toBe(40)
	})

	it('never moves the time back while the audio plays', async ({ signal }) => {
		const { audio, playback } = await renderAudio()

		signal.throwIfAborted()

		const now = vi.spyOn(performance, 'now').mockReturnValue(1000)

		await act(() => playback.play())

		audio.setTime(1)

		audio.holdOutput()

		expect(playback.currentTime).toBeCloseTo(1)

		now.mockReturnValue(1050)

		audio.setTime(2)

		expect(playback.currentTime).toBeCloseTo(1.05)

		// The next step of the output is behind the estimate.
		audio.holdOutput(false)

		audio.setLatency(0.98)

		expect(playback.currentTime).toBeCloseTo(1.05)
	})

	it('pauses the audio while a pointer drags the thumb, and plays on from the new time', async () => {
		const { container, audio, playback, play, seek } = await renderAudio()

		await act(() => playback.play())

		const mouse = holdPointer(getSlot(container, 'slider-control'), { clientX: 0, clientY: 0 })

		expect(playback.paused).toBe(true)

		expect(play).toBeUnpressed()

		fireEvent.change(seek, { target: { value: '30' } })

		expect(audio.sources).toHaveLength(1)

		await act(async () => mouse.release())

		await settle()

		expect(playback.paused).toBe(false)

		expect(audio.sources[1]?.started?.offset).toBe(30)
	})

	it('ends the audio after a drag to the end, and does not play it again from the start', async () => {
		const { container, audio, playback, seek } = await renderAudio()

		await act(() => playback.play())

		const mouse = holdPointer(getSlot(container, 'slider-control'), { clientX: 0, clientY: 0 })

		fireEvent.change(seek, { target: { value: '90' } })

		await act(async () => mouse.release())

		await settle()

		expect(playback.paused).toBe(true)

		expect(playback.currentTime).toBe(90)

		expect(audio.sources).toHaveLength(1)
	})

	it('starts the heard time again from the new offset at each play', async () => {
		const { audio, playback } = await renderAudio()

		await act(() => playback.play())

		audio.setTime(5)

		act(() => playback.pause())

		await act(() => playback.play())

		expect(playback.currentTime).toBeCloseTo(5)

		audio.setTime(6)

		expect(playback.currentTime).toBeCloseTo(6)
	})

	it('keeps a paused audio paused after a drag', async () => {
		const { container, playback, seek } = await renderAudio()

		const mouse = holdPointer(getSlot(container, 'slider-control'), { clientX: 0, clientY: 0 })

		fireEvent.change(seek, { target: { value: '30' } })

		await act(async () => mouse.release())

		await settle()

		expect(playback.paused).toBe(true)

		expect(playback.currentTime).toBe(30)
	})

	it('plays on after a pause and a play at once, before the suspend of the pause ends', async () => {
		const { playback } = await renderAudio()

		await act(() => playback.play())

		// A short press on the seek bar pauses and plays in one task.
		await act(async () => {
			playback.pause()

			await playback.play()
		})

		expect(playback.paused).toBe(false)
	})

	it('pauses at the heard time when the system stops the audio', async () => {
		const { audio, playback, play } = await renderAudio()

		await act(() => playback.play())

		audio.setTime(3)

		act(() => audio.setState('interrupted'))

		expect(play).toBeUnpressed()

		expect(playback.currentTime).toBe(3)

		expect(audio.sources[0]?.stopped).toBe(true)
	})

	it('starts a new source from a seek while the audio plays', async () => {
		const { audio, playback } = await renderAudio()

		await act(() => playback.play())

		audio.setTime(3)

		moveTo(playback, 40)

		expect(audio.sources[0]?.stopped).toBe(true)

		expect(audio.sources[1]?.started).toEqual({ when: 3, offset: 40 })

		expect(playback.currentTime).toBe(40)
	})

	it('pauses at the end, and a play at the end starts again from the start', async () => {
		const { audio, playback, play } = await renderAudio()

		await act(() => playback.play())

		act(() => audio.sources[0]?.onended?.())

		expect(play).toBeUnpressed()

		expect(playback.currentTime).toBe(90)

		await act(() => playback.play())

		expect(audio.sources[1]?.started?.offset).toBe(0)
	})

	it('moves the audio to the time of the seek bar', async () => {
		const { playback, seek } = await renderAudio()

		fireEvent.change(seek, { target: { value: '30' } })

		expect(playback.currentTime).toBe(30)

		expect(seek).toHaveAttribute('aria-valuetext', '0:30 of 1:30')
	})

	it('follows a seek of another part', async () => {
		const { playback, seek } = await renderAudio()

		moveTo(playback, 42)

		expect(seek).toHaveValue('42')

		expect(screen.getByRole('group')).toHaveTextContent('0:42 / 1:30')
	})

	it('moves the audio to a fine point of a press, and the last point is the end', async () => {
		const { playback, seek } = await renderAudio({}, 21.4)

		expect(Number(seek.step)).toBeCloseTo(0.01)

		fireEvent.change(seek, { target: { value: '7.37' } })

		expect(playback.currentTime).toBeCloseTo(7.37)

		fireEvent.change(seek, { target: { value: '21.4' } })

		expect(playback.currentTime).toBeCloseTo(21.4)
	})

	it('rounds the count of the points, so the grid stays nearest a hundredth of a second', async () => {
		const { seek } = await renderAudio({}, 21.406)

		// 2141 points of 0.009998 s, not 2140 points of 0.010003 s.
		expect(Number(seek.step)).toBeCloseTo(21.406 / 2141, 8)
	})

	it('makes one point of an audio shorter than a point', async () => {
		const { seek } = await renderAudio({}, 0.004)

		expect(Number(seek.step)).toBeCloseTo(0.004)
	})

	it('moves the audio at least one second for a change with no pointer, such as a key or a screen reader', async () => {
		const { playback, seek } = await renderAudio()

		moveTo(playback, 42)

		// An arrow key, or the step of a screen reader, moves one point of the grid.
		fireEvent.change(seek, { target: { value: '42.01' } })

		expect(playback.currentTime).toBe(43)

		fireEvent.change(seek, { target: { value: '42.99' } })

		expect(playback.currentTime).toBe(42)

		expect(seek).toHaveAttribute('aria-valuetext', '0:42 of 1:30')

		// Page Up moves a tenth of the length, which is more.
		fireEvent.change(seek, { target: { value: '51' } })

		expect(playback.currentTime).toBe(51)
	})

	it('keeps a step with no pointer inside the audio', async () => {
		const { playback, seek } = await renderAudio()

		moveTo(playback, 0.4)

		fireEvent.change(seek, { target: { value: '0' } })

		expect(playback.currentTime).toBe(0)

		moveTo(playback, 89.6)

		fireEvent.change(seek, { target: { value: '90' } })

		expect(playback.currentTime).toBe(90)
	})

	it('moves the audio by less than a second while a pointer holds the thumb', async () => {
		const { container, playback, seek } = await renderAudio()

		const mouse = holdPointer(getSlot(container, 'slider-control'), { clientX: 0, clientY: 0 })

		fireEvent.change(seek, { target: { value: '0.37' } })

		expect(playback.currentTime).toBeCloseTo(0.37)

		mouse.release()

		fireEvent.change(seek, { target: { value: '0.5' } })

		expect(playback.currentTime).toBeCloseTo(1.37)
	})

	it('reads the time each frame while the audio plays', async () => {
		const { audio, playback, seek } = await renderAudio()

		await act(() => playback.play())

		audio.setTime(12.34)

		await act(() => frames())

		expect(Number(seek.value)).toBeCloseTo(12.34)
	})

	it('shows the hours of a long audio', async () => {
		const { playback } = await renderAudio({}, 3725)

		moveTo(playback, 65)

		expect(screen.getByRole('group')).toHaveTextContent('0:01:05 / 1:02:05')
	})

	it('shows the hours of an audio exactly one hour long', async () => {
		await renderAudio({}, 3600)

		expect(screen.getByRole('group')).toHaveTextContent('0:00:00 / 1:00:00')
	})

	it('keeps the focus on the seek bar when a new source empties the audio', async () => {
		const user = setupUser()

		const { seek, rerender } = await renderAudio()

		await user.tab()

		await user.tab()

		expect(seek).toHaveFocus()

		rerender(<Audio src="/other.m4a" />)

		expect(seek).toHaveFocus()

		expect(seek).toHaveAttribute('aria-readonly', 'true')

		expect(screen.getByRole('group')).toHaveTextContent('0:00 / 0:00')

		await settle()

		expect(fetch).toHaveBeenLastCalledWith('/other.m4a', expect.anything())

		expect(screen.getByRole('group')).toHaveTextContent('0:00 / 1:30')
	})

	it('pauses at the heard time when a new source stops the audio', async () => {
		const { audio, playback, rerender } = await renderAudio()

		await act(() => playback.play())

		// The context renders past the end before the source fires `ended`.
		audio.setTime(95)

		const times: number[] = []

		playback.addEventListener('pause', () => times.push(playback.currentTime))

		rerender(<Audio src="/other.m4a" />)

		expect(times).toEqual([90])

		await settle()
	})

	it('empties the player when the src goes', async () => {
		const { playback, seek, rerender } = await renderAudio()

		await act(() => playback.play())

		rerender(<Audio />)

		expect(seek).toHaveAttribute('aria-readonly', 'true')

		expect(screen.getByRole('group')).toHaveTextContent('0:00 / 0:00')
	})

	it('stops the audio and closes its context when it unmounts', async () => {
		const { audio, playback, unmount } = await renderAudio()

		await act(() => playback.play())

		const closed = audio.closed

		unmount()

		expect(audio.sources[0]?.stopped).toBe(true)

		expect(audio.closed).toBe(closed + 1)
	})
})
