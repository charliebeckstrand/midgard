import { createRef } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { AudioPlayback } from '../../components/audio'
import { Audio } from '../../components/audio'
import type { HighlightProps, HighlightWord } from '../../components/highlight'
import { Highlight, HighlightSpeech, HighlightText } from '../../components/highlight'
import { act, allBySlot, getSlot, renderUI, setupUser, stubMatchMedia } from '../helpers'
import { stubWebAudio } from '../helpers/stub-web-audio'

const WORDS: HighlightWord[] = [
	{ text: 'The', start: 0, end: 0.5 },
	{ text: 'hare', start: 0.5, end: 1 },
	{ text: 'ran.', start: 1, end: 1.5 },
	{ text: 'The', start: 2, end: 2.5 },
	{ text: 'tortoise', start: 2.5, end: 3 },
	{ text: 'won', start: 3, end: 3.5 },
]

/** An audio element whose time a test sets, and then seeks to. */
function audioAt(audio: HTMLAudioElement, time: number) {
	Object.defineProperty(audio, 'currentTime', { value: time, configurable: true })

	act(() => {
		audio.dispatchEvent(new Event('seeked'))
	})
}

function renderReadAlong() {
	const media = createRef<HTMLAudioElement>()

	const view = renderUI(
		<>
			<Highlight words={WORDS} media={media}>
				<h2>
					<HighlightText text="The hare ran." />
				</h2>
				<p>
					<HighlightText text="Photo: a friend." />
				</p>
				<p>
					<HighlightText text="The tortoise won!" />
				</p>
			</Highlight>
			<audio ref={media}>
				<track kind="captions" />
			</audio>
		</>,
	)

	return { ...view, audio: media.current as HTMLAudioElement }
}

/** The lit words and the classes of their marks, with the word "hare" lit. */
function renderLook(look: Pick<HighlightProps, 'variant' | 'color'>) {
	const media = createRef<HTMLAudioElement>()

	const read = (next: typeof look) => (
		<>
			<Highlight words={WORDS} media={media} {...next}>
				<HighlightText text="The hare ran." />
			</Highlight>
			<audio ref={media}>
				<track kind="captions" />
			</audio>
		</>
	)

	const { container, rerender } = renderUI(read(look))

	audioAt(media.current as HTMLAudioElement, 0.7)

	return {
		container,
		lit: word(container, 'hare'),
		change: (next: typeof look) => rerender(read(next)),
	}
}

/** Records each time that the Highlight sets on `audio`. */
function trackSeeks(audio: HTMLAudioElement): number[] {
	const seeks: number[] = []

	Object.defineProperty(audio, 'currentTime', {
		configurable: true,
		get: () => seeks.at(-1) ?? 0,
		set: (time: number) => {
			seeks.push(time)
		},
	})

	return seeks
}

const word = (container: HTMLElement, text: string) =>
	allBySlot(container, 'highlight-word').find((item) => item.textContent === text) as HTMLElement

/** A paused `audio` whose `play` a test reads. */
function stubPlay(audio: HTMLAudioElement) {
	Object.defineProperty(audio, 'paused', { value: true, configurable: true })

	const play = vi.fn(() => Promise.resolve())

	audio.play = play

	return play
}

/** Presses `target` at the time `at`, in ms. */
function pressAt(target: HTMLElement, at: number) {
	const event = new MouseEvent('click', { bubbles: true })

	Object.defineProperty(event, 'timeStamp', { value: at })

	act(() => {
		target.dispatchEvent(event)
	})
}

const lit = (container: HTMLElement) =>
	allBySlot(container, 'highlight-word')
		.filter((word) => word.hasAttribute('data-active'))
		.map((word) => word.textContent)

describe('Highlight', () => {
	it('renders the text unchanged, with each word in a span', () => {
		const { container } = renderReadAlong()

		expect(getSlot(container, 'highlight')).toHaveTextContent(
			'The hare ran.Photo: a friend.The tortoise won!',
		)

		expect(allBySlot(container, 'highlight-word').map((word) => word.textContent)).toEqual([
			'The',
			'hare',
			'ran',
			'Photo',
			'a',
			'friend',
			'The',
			'tortoise',
			'won',
		])
	})

	it('lights the word that the media speaks, across the parts, past text that it does not speak', () => {
		const { container, audio } = renderReadAlong()

		expect(lit(container)).toEqual([])

		audioAt(audio, 0.7)

		expect(lit(container)).toEqual(['hare'])

		audioAt(audio, 2.6)

		expect(lit(container)).toEqual(['tortoise'])

		// The second "The" lights in the third part, not in the first.
		audioAt(audio, 2.1)

		const words = allBySlot(container, 'highlight-word')

		expect(words[6]).toHaveAttribute('data-active')

		expect(words[0]).not.toHaveAttribute('data-active')
	})

	it('keeps the reading order when a part mounts before the parts that it precedes', () => {
		const media = createRef<HTMLAudioElement>()

		const words: HighlightWord[] = [
			{ text: 'one', start: 0, end: 1 },
			{ text: 'two', start: 1, end: 2 },
		]

		const view = (first: boolean) => (
			<>
				<Highlight words={words} media={media}>
					{first ? <HighlightText text="one" /> : null}
					<HighlightText text="two" />
				</Highlight>
				<audio ref={media}>
					<track kind="captions" />
				</audio>
			</>
		)

		const { container, rerender } = renderUI(view(false))

		rerender(view(true))

		audioAt(media.current as HTMLAudioElement, 0.5)

		expect(lit(container)).toEqual(['one'])

		audioAt(media.current as HTMLAudioElement, 1.5)

		expect(lit(container)).toEqual(['two'])
	})

	it('follows a keyed move of the parts', async () => {
		const media = createRef<HTMLAudioElement>()

		const words: HighlightWord[] = [
			{ text: 'one', start: 0, end: 1 },
			{ text: 'two', start: 1, end: 2 },
		]

		const parts = (texts: string[]) => texts.map((text) => <HighlightText key={text} text={text} />)

		// The parent of the parts moves them. The Highlight and the parts do not render again.
		function Parts({ texts }: { texts: string[] }) {
			return <p>{parts(texts)}</p>
		}

		const view = (texts: string[]) => (
			<>
				<Highlight words={words} media={media}>
					<Parts texts={texts} />
				</Highlight>
				<audio ref={media}>
					<track kind="captions" />
				</audio>
			</>
		)

		const { container, rerender } = renderUI(view(['two', 'one']))

		await act(async () => {
			rerender(view(['one', 'two']))
		})

		audioAt(media.current as HTMLAudioElement, 0.5)

		expect(lit(container)).toEqual(['one'])
	})

	it('pairs the words again when a part unmounts', () => {
		const media = createRef<HTMLAudioElement>()

		const words: HighlightWord[] = [{ text: 'fox', start: 0, end: 1 }]

		const view = (first: boolean) => (
			<>
				<Highlight words={words} media={media}>
					{first ? <HighlightText text="fox" /> : null}
					<HighlightText text="fox" />
				</Highlight>
				<audio ref={media}>
					<track kind="captions" />
				</audio>
			</>
		)

		const { container, rerender } = renderUI(view(true))

		rerender(view(false))

		audioAt(media.current as HTMLAudioElement, 0.5)

		// The word pairs with the part that stays, not with the part that left.
		expect(lit(container)).toEqual(['fox'])
	})

	it('pairs the words again when the text of a part changes', () => {
		const media = createRef<HTMLAudioElement>()

		const words: HighlightWord[] = [
			{ text: 'red', start: 0, end: 1 },
			{ text: 'fox', start: 1, end: 2 },
		]

		const view = (text: string) => (
			<>
				<Highlight words={words} media={media}>
					<HighlightText text={text} />
					<HighlightText text="fox" />
				</Highlight>
				<audio ref={media}>
					<track kind="captions" />
				</audio>
			</>
		)

		const { container, rerender } = renderUI(view('a blue'))

		audioAt(media.current as HTMLAudioElement, 0.5)

		expect(lit(container)).toEqual([])

		rerender(view('a red'))

		audioAt(media.current as HTMLAudioElement, 0.6)

		expect(lit(container)).toEqual(['red'])

		audioAt(media.current as HTMLAudioElement, 1.5)

		expect(lit(container)).toEqual(['fox'])
	})

	it('pairs the words again when the words of the audio change', () => {
		const media = createRef<HTMLAudioElement>()

		const view = (words: HighlightWord[]) => (
			<>
				<Highlight words={words} media={media}>
					<HighlightText text="red fox" />
				</Highlight>
				<audio ref={media}>
					<track kind="captions" />
				</audio>
			</>
		)

		const { container, rerender } = renderUI(view([{ text: 'red', start: 0, end: 1 }]))

		rerender(view([{ text: 'fox', start: 2, end: 3 }]))

		audioAt(media.current as HTMLAudioElement, 2.5)

		expect(lit(container)).toEqual(['fox'])
	})

	it('follows a media that already plays when the Highlight mounts', async () => {
		const media = createRef<HTMLAudioElement>()

		const audio = document.createElement('audio')

		Object.defineProperty(audio, 'paused', { value: false, configurable: true })

		Object.defineProperty(audio, 'currentTime', { value: 0.2, configurable: true })

		media.current = audio

		const { container } = renderUI(
			<Highlight words={WORDS} media={media}>
				<HighlightText text="The hare ran." />
			</Highlight>,
		)

		Object.defineProperty(audio, 'currentTime', { value: 0.7, configurable: true })

		await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))

		expect(lit(container)).toEqual(['hare'])
	})

	it('keeps the word before a pause lit through the pause', () => {
		const { container, audio } = renderReadAlong()

		audioAt(audio, 1.2)

		audioAt(audio, 1.7)

		expect(lit(container)).toEqual(['ran'])
	})

	it('lights nothing after the end of the last word', () => {
		const { container, audio } = renderReadAlong()

		audioAt(audio, 3.2)

		audioAt(audio, 3.7)

		expect(lit(container)).toEqual([])
	})

	it('lights the word on the frame after the time moves while the media plays', async () => {
		const { container, audio } = renderReadAlong()

		Object.defineProperty(audio, 'paused', { value: false, configurable: true })

		act(() => {
			audio.dispatchEvent(new Event('play'))
		})

		Object.defineProperty(audio, 'currentTime', { value: 3.2, configurable: true })

		await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))

		expect(lit(container)).toEqual(['won'])

		// The next frame reads the time again, with no event in between.
		Object.defineProperty(audio, 'currentTime', { value: 0.7, configurable: true })

		await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))

		expect(lit(container)).toEqual(['hare'])
	})

	it('moves the media to the word that the reader presses', async () => {
		const user = setupUser()

		const { container, audio } = renderReadAlong()

		const seeks = trackSeeks(audio)

		await user.click(word(container, 'tortoise'))

		expect(seeks).toEqual([2.5])
	})

	it('shows a word inside a Highlight as a press target, lit or not, and a word outside as text', () => {
		const { container, audio } = renderReadAlong()

		expect(word(container, 'tortoise')).toHaveClass('cursor-pointer')

		audioAt(audio, 2.7)

		expect(word(container, 'tortoise')).toHaveAttribute('data-active')

		expect(word(container, 'tortoise')).toHaveClass('cursor-pointer')

		const alone = renderUI(<HighlightText text="Alone" />)

		expect(getSlot(alone.container, 'highlight-word')).not.toHaveClass('cursor-pointer')
	})

	it('moves the media to the word before a pressed word with no time', async () => {
		const user = setupUser()

		const { container, audio } = renderReadAlong()

		const seeks = trackSeeks(audio)

		await user.click(word(container, 'friend'))

		expect(seeks).toEqual([1])
	})

	it('moves nothing when a press ends a selection of the text', () => {
		const { container, audio } = renderReadAlong()

		const seeks = trackSeeks(audio)

		const target = word(container, 'tortoise')

		document.getSelection()?.selectAllChildren(target)

		act(() => {
			target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		})

		expect(seeks).toEqual([])
	})

	it('plays the media from a word that the reader presses twice inside a double tap', () => {
		const { container, audio } = renderReadAlong()

		const seeks = trackSeeks(audio)

		const play = stubPlay(audio)

		pressAt(word(container, 'tortoise'), 1000)

		expect(play).not.toHaveBeenCalled()

		pressAt(word(container, 'tortoise'), 1400)

		expect(seeks).toEqual([2.5, 2.5])

		expect(play).toHaveBeenCalledOnce()
	})

	it('handles a play of a double press that the media refuses', () => {
		const { container, audio } = renderReadAlong()

		stubPlay(audio)

		const refusal = Promise.reject(new DOMException('No gesture', 'NotAllowedError'))

		// The test keeps the rejection handled, so only the spy reads the catch.
		refusal.then(undefined, () => {})

		const caught = vi.spyOn(refusal, 'catch')

		audio.play = () => refusal

		pressAt(word(container, 'tortoise'), 1000)

		pressAt(word(container, 'tortoise'), 1400)

		expect(caught).toHaveBeenCalledOnce()
	})

	it('takes a third quick press as a single press', () => {
		const { container, audio } = renderReadAlong()

		const seeks = trackSeeks(audio)

		const play = stubPlay(audio)

		const target = word(container, 'tortoise')

		pressAt(target, 1000)

		pressAt(target, 1200)

		pressAt(target, 1400)

		expect(seeks).toEqual([2.5, 2.5, 2.5])

		expect(play).toHaveBeenCalledOnce()
	})

	it('plays from a double click that selects its word', () => {
		const { container, audio } = renderReadAlong()

		const seeks = trackSeeks(audio)

		const play = stubPlay(audio)

		const target = word(container, 'tortoise')

		pressAt(target, 1000)

		document.getSelection()?.selectAllChildren(target)

		pressAt(target, 1200)

		expect(seeks).toEqual([2.5, 2.5])

		expect(play).toHaveBeenCalledOnce()
	})

	it('plays nothing for two presses farther apart than a double tap, or on two words', () => {
		const { container, audio } = renderReadAlong()

		const play = stubPlay(audio)

		trackSeeks(audio)

		pressAt(word(container, 'tortoise'), 1000)

		pressAt(word(container, 'tortoise'), 1401)

		pressAt(word(container, 'won'), 1500)

		expect(play).not.toHaveBeenCalled()
	})

	it('lights the word at the time of a paused media past its start when it mounts', () => {
		const media = createRef<HTMLAudioElement>()

		const audio = document.createElement('audio')

		Object.defineProperty(audio, 'currentTime', { value: 0.7, configurable: true })

		media.current = audio

		const { container } = renderUI(
			<Highlight words={WORDS} media={media}>
				<HighlightText text="The hare ran." />
			</Highlight>,
		)

		expect(lit(container)).toEqual(['hare'])
	})

	it('lights the first word after a press on it while the media is paused at its start', () => {
		const { container, audio } = renderReadAlong()

		trackSeeks(audio)

		pressAt(word(container, 'The'), 1000)

		act(() => {
			audio.dispatchEvent(new Event('seeked'))
		})

		expect(lit(container)).toEqual(['The'])
	})

	it('lights no word after a seek to the start of a paused media', () => {
		const { container, audio } = renderReadAlong()

		audioAt(audio, 0)

		expect(lit(container)).toEqual([])
	})

	it('plays from a lit word that a double press lit with its first press', () => {
		const { container, audio } = renderReadAlong()

		trackSeeks(audio)

		const play = stubPlay(audio)

		const pause = vi.fn()

		audio.pause = pause

		const target = word(container, 'tortoise')

		pressAt(target, 1000)

		act(() => {
			audio.dispatchEvent(new Event('seeked'))
		})

		expect(target).toHaveAttribute('data-active')

		pressAt(target, 1200)

		expect(play).toHaveBeenCalledOnce()

		expect(pause).not.toHaveBeenCalled()
	})

	it('lights no word for new words of the audio while the media is paused at its start', () => {
		const media = createRef<HTMLAudioElement>()

		const view = (words: HighlightWord[]) => (
			<>
				<Highlight words={words} media={media}>
					<HighlightText text="The hare ran." />
				</Highlight>
				<audio ref={media}>
					<track kind="captions" />
				</audio>
			</>
		)

		const { container, rerender } = renderUI(view(WORDS))

		const audio = media.current as HTMLAudioElement

		trackSeeks(audio)

		pressAt(word(container, 'The'), 1000)

		act(() => {
			audio.dispatchEvent(new Event('seeked'))
		})

		expect(lit(container)).toEqual(['The'])

		rerender(view([...WORDS]))

		expect(lit(container)).toEqual([])
	})

	it('resets the read-along when the reader presses the lit word', () => {
		const { container, audio } = renderReadAlong()

		audioAt(audio, 2.7)

		expect(lit(container)).toEqual(['tortoise'])

		const seeks = trackSeeks(audio)

		const pause = vi.fn()

		audio.pause = pause

		pressAt(word(container, 'tortoise'), 1000)

		expect(pause).toHaveBeenCalledOnce()

		expect(seeks).toEqual([0])

		expect(lit(container)).toEqual([])

		act(() => {
			audio.dispatchEvent(new Event('seeked'))
		})

		expect(lit(container)).toEqual([])
	})

	it('resets the read-along of an Audio, whose pause and seek fire at once, when the reader presses the lit word', async () => {
		const sound = stubWebAudio(4)

		const media = createRef<AudioPlayback>()

		const { container } = renderUI(
			<>
				<Highlight words={WORDS} media={media}>
					<HighlightText text="The hare ran. The tortoise won!" />
				</Highlight>
				<Audio ref={media} src="/story.m4a" />
			</>,
		)

		const playback = media.current as AudioPlayback

		await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

		await act(() => playback.play())

		sound.setTime(2.7)

		act(() => {
			playback.dispatchEvent(new Event('seeked'))
		})

		expect(lit(container)).toEqual(['tortoise'])

		pressAt(word(container, 'tortoise'), 1000)

		expect(playback.paused).toBe(true)

		expect(playback.currentTime).toBe(0)

		// The first word starts at 0, so a read-along that the press did not
		// stop lights it.
		expect(lit(container)).toEqual([])
	})

	it('lights no word after the Audio loads a new src', async () => {
		stubWebAudio(4)

		const media = createRef<AudioPlayback>()

		const view = (src: string) => (
			<>
				<Highlight words={WORDS} media={media}>
					<HighlightText text="The hare ran. The tortoise won!" />
				</Highlight>
				<Audio ref={media} src={src} />
			</>
		)

		const { container, rerender } = renderUI(view('/one.m4a'))

		const playback = media.current as AudioPlayback

		await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

		act(() => {
			playback.currentTime = 2.7
		})

		expect(lit(container)).toEqual(['tortoise'])

		rerender(view('/two.m4a'))

		expect(lit(container)).toEqual([])

		await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

		expect(playback.duration).toBe(4)

		expect(lit(container)).toEqual([])
	})

	it('lights no word after a media element empties for a new source', () => {
		const { container, audio } = renderReadAlong()

		audioAt(audio, 2.7)

		expect(lit(container)).toEqual(['tortoise'])

		Object.defineProperty(audio, 'currentTime', { value: 0, configurable: true })

		act(() => {
			audio.dispatchEvent(new Event('emptied'))
		})

		expect(lit(container)).toEqual([])

		// The first word starts at 0, so a read-along that the new source did
		// not stop lights it.
		act(() => {
			audio.dispatchEvent(new Event('loadedmetadata'))
		})

		expect(lit(container)).toEqual([])
	})

	it('splits the text the same on the server', () => {
		const html = renderToString(<HighlightText text="Hi, you." />)

		expect(html).toBe(
			'<span data-slot="highlight-text"><span data-slot="highlight-word">Hi</span>, <span data-slot="highlight-word">you</span>.</span>',
		)
	})

	it('lights nothing outside a Highlight', () => {
		const { container } = renderUI(<HighlightText text="Alone here" />)

		expect(lit(container)).toEqual([])

		expect(allBySlot(container, 'highlight-word')).toHaveLength(2)
	})
})

describe('Highlight follow scroll', () => {
	/** Renders the read-along with an audio that plays, and spies on the scroll of each word. */
	function renderPlaying() {
		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		const view = renderReadAlong()

		Object.defineProperty(view.audio, 'paused', { value: false, configurable: true })

		return { ...view, scroll }
	}

	it('scrolls the lit word with a smooth scroll while the media plays', async () => {
		const { audio, scroll } = renderPlaying()

		audioAt(audio, 0.7)

		await act(() => Promise.resolve())

		expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' })
	})

	it('scrolls with no animation when the reader asks for reduced motion', async () => {
		stubMatchMedia((query) => query.includes('reduce'))

		const { audio, scroll } = renderPlaying()

		audioAt(audio, 0.7)

		await act(() => Promise.resolve())

		expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'auto' })
	})

	it('scrolls nothing while a speech is paused', async () => {
		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		const speech = new HighlightSpeech()

		Object.defineProperty(speech, 'spoken', { get: () => [1, 1] })

		renderUI(
			<Highlight speech={speech}>
				<HighlightText text="The hare ran." />
			</Highlight>,
		)

		act(() => {
			speech.dispatchEvent(new Event('word'))
		})

		await act(() => Promise.resolve())

		expect(scroll).not.toHaveBeenCalled()
	})

	it('scrolls the lit word while a speech plays', async () => {
		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		const speech = new HighlightSpeech()

		Object.defineProperty(speech, 'paused', { get: () => false })

		Object.defineProperty(speech, 'spoken', { get: () => [1, 1] })

		renderUI(
			<Highlight speech={speech}>
				<HighlightText text="The hare ran." />
			</Highlight>,
		)

		act(() => {
			speech.dispatchEvent(new Event('word'))
		})

		await act(() => Promise.resolve())

		expect(scroll.mock.contexts.at(-1)).toHaveTextContent('hare')
	})
})

describe('Highlight mark', () => {
	it('gives only the lit word a mark, as a blue outline by default', () => {
		const { container, lit } = renderLook({})

		expect(allBySlot(container, 'mark')).toHaveLength(1)

		expect(getSlot(lit, 'mark')).toHaveClass('outline-1', 'outline-blue-500/50')

		expect(lit).toHaveClass('text-zinc-950')
	})

	it('changes the mark of the lit word with the variant and the color', () => {
		const { lit, change } = renderLook({})

		change({ variant: 'underline', color: 'violet' })

		expect(getSlot(lit, 'mark')).toHaveClass('bg-violet-600')
	})

	it('draws a bar in the given color for the underline, and keeps the ink of the text', () => {
		const { lit } = renderLook({ variant: 'underline', color: 'violet' })

		expect(getSlot(lit, 'mark')).toHaveClass('bottom-0.5', 'bg-violet-600')

		expect(getSlot(lit, 'mark')).not.toHaveClass('outline-1')

		expect(lit).not.toHaveClass('text-zinc-950')
	})
})
