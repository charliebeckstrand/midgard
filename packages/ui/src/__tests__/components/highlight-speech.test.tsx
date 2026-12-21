import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { createRef } from 'react'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { AudioPlayback } from '../../components/audio'
import { Audio } from '../../components/audio'
import { Highlight, HighlightSpeech, HighlightText } from '../../components/highlight'
import { act, allBySlot, renderUI } from '../helpers'
import { stubWebAudio } from '../helpers/stub-web-audio'

/** An utterance that the fake engine holds: its text, its voice, and its listeners. */
class FakeUtterance extends EventTarget {
	lang = ''

	voice: SpeechSynthesisVoice | null = null

	rate = 1

	readonly text: string

	constructor(text: string) {
		super()

		this.text = text
	}
}

/** A speech engine that speaks nothing, and fires the events that a test asks for. */
class FakeSynthesis extends EventTarget {
	queue: FakeUtterance[] = []

	voices: SpeechSynthesisVoice[] = []

	cancels = 0

	speak(utterance: FakeUtterance) {
		this.queue.push(utterance)
	}

	// A cancel ends each queued utterance with a `canceled` error, as the engines do.
	cancel() {
		this.cancels++

		const queue = this.queue

		this.queue = []

		for (const utterance of queue) utterance.dispatchEvent(makeError('canceled'))
	}

	getVoices() {
		return this.voices
	}
}

function makeError(error: string) {
	return Object.assign(new Event('error'), { error })
}

function makeVoice(name: string, lang: string, localService: boolean, isDefault = false) {
	return { name, lang, localService, default: isDefault, voiceURI: name } as SpeechSynthesisVoice
}

let synthesis: FakeSynthesis

beforeEach(() => {
	synthesis = new FakeSynthesis()

	vi.stubGlobal('speechSynthesis', synthesis)

	vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
})

/** Fires a word boundary on the utterance at `index` of the queue. */
function boundary(index: number, charIndex: number, charLength = 0) {
	const utterance = synthesis.queue[index] as FakeUtterance

	act(() => {
		utterance.dispatchEvent(
			Object.assign(new Event('boundary'), { name: 'word', charIndex, charLength }),
		)
	})
}

/** Ends the utterance at `index` of the queue, as the engine does when it speaks it all. */
function finish(index: number) {
	const utterance = synthesis.queue[index] as FakeUtterance

	act(() => {
		utterance.dispatchEvent(new Event('end'))
	})
}

function renderSpeech(speech = new HighlightSpeech({ lang: 'en' })) {
	const view = renderUI(
		<Highlight speech={speech}>
			<h2>
				<HighlightText text="The hare ran." />
			</h2>
			<p>
				<HighlightText text="At 9:30 the tortoise won!" />
			</p>
		</Highlight>,
	)

	return { ...view, speech }
}

/** The playback of an `Audio` on the page, with its audio decoded. */
async function renderPlayback() {
	stubWebAudio(4)

	const media = createRef<AudioPlayback>()

	renderUI(<Audio ref={media} src="/story.m4a" />)

	await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

	return media.current as AudioPlayback
}

const lit = (container: HTMLElement) =>
	allBySlot(container, 'highlight-word')
		.filter((word) => word.hasAttribute('data-active'))
		.map((word) => word.textContent)

const word = (container: HTMLElement, text: string) =>
	allBySlot(container, 'highlight-word').find((item) => item.textContent === text) as HTMLElement

/** Presses `target` at the time `at`, in ms. */
function pressAt(target: HTMLElement, at: number) {
	const event = new MouseEvent('click', { bubbles: true })

	Object.defineProperty(event, 'timeStamp', { value: at })

	act(() => {
		target.dispatchEvent(event)
	})
}

const texts = () => synthesis.queue.map((utterance) => utterance.text)

describe('HighlightSpeech', () => {
	it('speaks one utterance for each part, in reading order', () => {
		const { speech } = renderSpeech()

		act(() => speech.play())

		expect(texts()).toEqual(['The hare ran.', 'At 9:30 the tortoise won!'])

		expect(speech.paused).toBe(false)
	})

	it('pauses, with its queue canceled, when an Audio of the page plays', async () => {
		const playback = await renderPlayback()

		const { speech } = renderSpeech()

		act(() => speech.play())

		await act(() => playback.play())

		expect(speech.paused).toBe(true)

		expect(synthesis.queue).toEqual([])

		expect(playback.paused).toBe(false)
	})

	it('pauses an Audio of the page that plays when it plays', async () => {
		const playback = await renderPlayback()

		const { speech } = renderSpeech()

		await act(() => playback.play())

		act(() => speech.play())

		expect(playback.paused).toBe(true)

		expect(speech.paused).toBe(false)

		expect(texts()).toEqual(['The hare ran.', 'At 9:30 the tortoise won!'])
	})

	it('pauses another speech that plays when it plays', () => {
		const { speech: first } = renderSpeech()

		const { speech: second } = renderSpeech()

		act(() => first.play())

		act(() => second.play())

		expect(first.paused).toBe(true)

		expect(second.paused).toBe(false)
	})

	it('lights the word at each boundary, across the parts', () => {
		const { container, speech } = renderSpeech()

		act(() => speech.play())

		expect(lit(container)).toEqual([])

		boundary(0, 4, 4)

		expect(lit(container)).toEqual(['hare'])

		boundary(1, 8, 3)

		expect(lit(container)).toEqual(['the'])
	})

	it('lights each word inside the length of a boundary', () => {
		const { container, speech } = renderSpeech()

		act(() => speech.play())

		// Safari reports "9:30" as one word, which the text splits in two.
		boundary(1, 3, 4)

		expect(lit(container)).toEqual(['9', '30'])
	})

	it('moves no lit word at a sentence boundary', () => {
		const { container, speech } = renderSpeech()

		act(() => speech.play())

		boundary(0, 4, 4)

		act(() => {
			synthesis.queue[0]?.dispatchEvent(
				Object.assign(new Event('boundary'), { name: 'sentence', charIndex: 0, charLength: 0 }),
			)
		})

		expect(lit(container)).toEqual(['hare'])
	})

	it('lights the first word after a boundary with no length in a space', () => {
		const { container, speech } = renderSpeech()

		act(() => speech.play())

		boundary(0, 3)

		expect(lit(container)).toEqual(['hare'])
	})

	it('lights the word of a boundary with no length inside it', () => {
		const { container, speech } = renderSpeech()

		act(() => speech.play())

		boundary(0, 6)

		expect(lit(container)).toEqual(['hare'])
	})

	it('cancels on a pause, and speaks from the lit word on the next play', () => {
		const { container, speech } = renderSpeech()

		act(() => speech.play())

		boundary(1, 8, 3)

		act(() => speech.pause())

		expect(speech.paused).toBe(true)

		expect(synthesis.queue).toEqual([])

		expect(lit(container)).toEqual(['the'])

		act(() => speech.play())

		expect(texts()).toEqual(['the tortoise won!'])

		// The index of a boundary counts from the start of the utterance.
		boundary(0, 4, 8)

		expect(lit(container)).toEqual(['tortoise'])
	})

	it('keeps the lit word lit across a pause and a play, with no blink', () => {
		const { container, speech } = renderSpeech()

		const lights: string[][] = []

		act(() => speech.play())

		boundary(0, 4, 4)

		act(() => speech.pause())

		speech.addEventListener('word', () => lights.push(lit(container)))

		act(() => speech.play())

		expect(lit(container)).toEqual(['hare'])

		boundary(0, 0, 4)

		expect(lit(container)).toEqual(['hare'])

		expect(lights).toEqual([])
	})

	it('lights no word on a play with a voice that has reported no word yet', () => {
		synthesis.voices = [makeVoice('Samantha', 'en-US', true), makeVoice('Daniel', 'en-GB', true)]

		const { container, speech } = renderSpeech()

		act(() => speech.play())

		boundary(0, 4, 4)

		act(() => speech.pause())

		speech.voice = 'Daniel'

		act(() => speech.play())

		expect(lit(container)).toEqual([])
	})

	it('tells two voices of one name apart by their URI', () => {
		synthesis.voices = [
			{ ...makeVoice('Alex', 'en-US', true), voiceURI: 'alex-us' },
			{ ...makeVoice('Alex', 'en-GB', true), voiceURI: 'alex-gb' },
		]

		const { container, speech } = renderSpeech(new HighlightSpeech({ lang: 'en-US' }))

		act(() => speech.play())

		boundary(0, 4, 4)

		act(() => speech.pause())

		speech.lang = 'en-GB'

		act(() => speech.play())

		expect(synthesis.queue[0]?.voice?.voiceURI).toBe('alex-gb')

		expect(lit(container)).toEqual([])
	})

	it('speaks from the same word after a pause before the first boundary of a speak', () => {
		const { container, speech } = renderSpeech()

		pressAt(word(container, 'tortoise'), 1000)

		act(() => speech.play())

		act(() => speech.pause())

		act(() => speech.play())

		expect(texts()).toEqual(['tortoise won!'])
	})

	it('speaks from the same word after another speech cancels the queue before the first boundary', () => {
		const { container, speech } = renderSpeech()

		pressAt(word(container, 'tortoise'), 1000)

		act(() => speech.play())

		act(() => {
			synthesis.queue[0]?.dispatchEvent(makeError('interrupted'))
		})

		act(() => speech.play())

		expect(texts()).toEqual(['tortoise won!'])
	})

	it('pauses at the start and lights nothing at the end of the last part', () => {
		const { container, speech } = renderSpeech()

		const ended = vi.fn()

		speech.addEventListener('ended', ended)

		act(() => speech.play())

		boundary(1, 21, 3)

		finish(1)

		expect(speech.paused).toBe(true)

		expect(speech.spoken).toBeNull()

		expect(lit(container)).toEqual([])

		expect(ended).toHaveBeenCalledOnce()
	})

	it('pauses at the word, with no cancel and no error, when another speech cancels the queue', () => {
		const { container, speech } = renderSpeech()

		const error = vi.fn()

		speech.addEventListener('error', error)

		act(() => speech.play())

		boundary(0, 4, 4)

		const cancels = synthesis.cancels

		act(() => {
			synthesis.queue[0]?.dispatchEvent(makeError('interrupted'))
		})

		expect(speech.paused).toBe(true)

		expect(synthesis.cancels).toBe(cancels)

		expect(lit(container)).toEqual(['hare'])

		expect(error).not.toHaveBeenCalled()
	})

	it('takes no boundary of an utterance that a pause canceled', () => {
		const { container, speech } = renderSpeech()

		act(() => speech.play())

		const old = synthesis.queue[0] as FakeUtterance

		boundary(0, 0, 3)

		act(() => speech.pause())

		act(() => {
			old.dispatchEvent(
				Object.assign(new Event('boundary'), { name: 'word', charIndex: 9, charLength: 4 }),
			)
		})

		expect(lit(container)).toEqual(['The'])
	})

	it('pauses and fires error when the engine fails', () => {
		const { speech } = renderSpeech()

		const error = vi.fn()

		speech.addEventListener('error', error)

		act(() => speech.play())

		act(() => {
			synthesis.queue[0]?.dispatchEvent(makeError('synthesis-failed'))
		})

		expect(speech.paused).toBe(true)

		expect(error).toHaveBeenCalledOnce()
	})

	it('picks a voice on the device for the language before an online default voice', () => {
		synthesis.voices = [
			makeVoice('Google US English', 'en-US', false, true),
			makeVoice('Thomas', 'fr-FR', true),
			makeVoice('Samantha', 'en_US', true),
		]

		const { speech } = renderSpeech()

		act(() => speech.play())

		expect(synthesis.queue[0]?.voice?.name).toBe('Samantha')
	})

	it('picks the default voice of the device before another voice on the device', () => {
		synthesis.voices = [
			makeVoice('Daniel', 'en-GB', true),
			makeVoice('Samantha', 'en-US', true, true),
		]

		const { speech } = renderSpeech()

		act(() => speech.play())

		expect(synthesis.queue[0]?.voice?.name).toBe('Samantha')
	})

	it('speaks at the rate and in the language of the speech', () => {
		const { speech } = renderSpeech(new HighlightSpeech({ lang: 'fr', rate: 1.5 }))

		act(() => speech.play())

		expect(synthesis.queue.map(({ lang, rate, voice }) => ({ lang, rate, voice }))).toEqual([
			{ lang: 'fr', rate: 1.5, voice: null },
			{ lang: 'fr', rate: 1.5, voice: null },
		])
	})

	it('speaks in the language of the document when the speech names none', () => {
		document.documentElement.lang = 'de'

		onTestFinished(() => {
			document.documentElement.removeAttribute('lang')
		})

		const { speech } = renderSpeech(new HighlightSpeech())

		act(() => speech.play())

		expect(synthesis.queue[0]?.lang).toBe('de')
	})

	it('takes the language of the voice that it picks', () => {
		synthesis.voices = [makeVoice('Samantha', 'en-US', true)]

		const { speech } = renderSpeech()

		act(() => speech.play())

		expect(synthesis.queue[0]?.lang).toBe('en-US')
	})

	it('picks the voice that the speech names', () => {
		synthesis.voices = [makeVoice('Samantha', 'en-US', true), makeVoice('Daniel', 'en-GB', true)]

		const { speech } = renderSpeech(new HighlightSpeech({ lang: 'en', voice: 'Daniel' }))

		act(() => speech.play())

		expect(synthesis.queue[0]?.voice?.name).toBe('Daniel')
	})

	it('starts to load the voices when the Highlight mounts, before the first play', () => {
		const voices = [makeVoice('Samantha', 'en-US', true)]

		// Chrome starts to load its list at the first read, and gives it after
		// `voiceschanged`.
		let asked = false

		synthesis.getVoices = () => {
			asked = true

			return synthesis.voices
		}

		const { speech } = renderSpeech()

		if (asked) {
			synthesis.voices = voices

			synthesis.dispatchEvent(new Event('voiceschanged'))
		}

		synthesis.getVoices = () => (synthesis.voices.length ? synthesis.voices : [])

		synthesis.voices = asked ? voices : []

		act(() => speech.play())

		expect(synthesis.queue[0]?.voice?.name).toBe('Samantha')
	})

	it('reads the voices that arrive after the first read', () => {
		const { speech } = renderSpeech()

		synthesis.voices = [makeVoice('Samantha', 'en-US', true)]

		synthesis.dispatchEvent(new Event('voiceschanged'))

		act(() => speech.play())

		expect(synthesis.queue[0]?.voice?.name).toBe('Samantha')
	})

	it('fires error and stays paused where the browser has no speech', () => {
		vi.stubGlobal('speechSynthesis', undefined)

		Reflect.deleteProperty(window, 'speechSynthesis')

		const speech = new HighlightSpeech()

		const error = vi.fn()

		speech.addEventListener('error', error)

		speech.play()

		expect(speech.paused).toBe(true)

		expect(error).toHaveBeenCalledOnce()
	})

	it('ends at once, and plays again, with no part to speak', () => {
		const speech = new HighlightSpeech()

		const ended = vi.fn()

		speech.addEventListener('ended', ended)

		speech.play()

		expect(speech.paused).toBe(true)

		expect(ended).toHaveBeenCalledOnce()

		speech.play()

		expect(ended).toHaveBeenCalledTimes(2)
	})

	it('speaks on when a part mounts again with the same text', () => {
		const speech = new HighlightSpeech({ lang: 'en' })

		const tree = (key: string) => (
			<Highlight speech={speech}>
				<HighlightText key={key} text="The hare ran." />
			</Highlight>
		)

		const { rerender } = renderUI(tree('a'))

		act(() => speech.play())

		rerender(tree('b'))

		expect(speech.paused).toBe(false)

		expect(texts()).toEqual(['The hare ran.'])
	})

	it('holds each queued utterance, so a garbage collection keeps its listeners', async () => {
		setFlagsFromString('--expose_gc')

		const collect = runInNewContext('gc') as () => void

		// WebKit holds a queued utterance only weakly, so the page must hold it.
		const held: WeakRef<FakeUtterance>[] = []

		synthesis.speak = (utterance) => {
			held.push(new WeakRef(utterance))
		}

		const { speech } = renderSpeech()

		act(() => speech.play())

		// A weak reference keeps its target until the end of the current task.
		await new Promise((resolve) => setTimeout(resolve, 0))

		collect()

		expect(held.map((ref) => ref.deref() !== undefined)).toEqual([true, true])
	})

	it('stops the speech, and its listener of the voices, when the Highlight unmounts', () => {
		const listen = vi.spyOn(synthesis, 'addEventListener')

		const { speech, unmount } = renderSpeech()

		act(() => speech.play())

		unmount()

		const options = listen.mock.calls.at(-1)?.[2] as AddEventListenerOptions

		expect(options.signal?.aborted).toBe(true)

		expect(speech.paused).toBe(true)

		expect(synthesis.queue).toEqual([])
	})

	it('stops at the start when the text changes', () => {
		const speech = new HighlightSpeech({ lang: 'en' })

		const { rerender } = renderUI(
			<Highlight speech={speech}>
				<HighlightText text="The hare ran." />
			</Highlight>,
		)

		act(() => speech.play())

		boundary(0, 4, 4)

		rerender(
			<Highlight speech={speech}>
				<HighlightText text="The tortoise won." />
			</Highlight>,
		)

		expect(speech.paused).toBe(true)

		expect(speech.spoken).toBeNull()
	})
})

describe('Highlight with a speech', () => {
	it('lights a word that the reader presses while the speech is paused, and speaks nothing', () => {
		const { container, speech } = renderSpeech()

		pressAt(word(container, 'tortoise'), 1000)

		expect(lit(container)).toEqual(['tortoise'])

		expect(synthesis.queue).toEqual([])

		act(() => speech.play())

		expect(texts()).toEqual(['tortoise won!'])
	})

	it('speaks from a word that the reader presses while the speech plays, past the end of the old run', () => {
		const { container, speech } = renderSpeech()

		const ended = vi.fn()

		speech.addEventListener('ended', ended)

		act(() => speech.play())

		const old = synthesis.queue[1] as FakeUtterance

		pressAt(word(container, 'hare'), 1000)

		expect(texts()).toEqual(['hare ran.', 'At 9:30 the tortoise won!'])

		// The engine can end a canceled utterance late.
		act(() => {
			old.dispatchEvent(new Event('end'))
		})

		expect(speech.paused).toBe(false)

		expect(ended).not.toHaveBeenCalled()

		boundary(0, 0, 4)

		expect(lit(container)).toEqual(['hare'])
	})

	it('lights no word while a voice that reports no word speaks from a pressed word', () => {
		const { container, speech } = renderSpeech()

		pressAt(word(container, 'tortoise'), 1000)

		expect(lit(container)).toEqual(['tortoise'])

		act(() => speech.play())

		expect(lit(container)).toEqual([])
	})

	it('speaks from a word that the reader presses twice inside a double tap', () => {
		const { container, speech } = renderSpeech()

		pressAt(word(container, 'won'), 1000)

		pressAt(word(container, 'won'), 1300)

		expect(speech.paused).toBe(false)

		expect(texts()).toEqual(['won!'])
	})

	it('speaks from the lit word that the reader presses twice, past the reset of the first press', () => {
		const { container, speech } = renderSpeech()

		act(() => speech.play())

		boundary(0, 4, 4)

		pressAt(word(container, 'hare'), 1000)

		pressAt(word(container, 'hare'), 1300)

		expect(speech.paused).toBe(false)

		expect(texts()).toEqual(['hare ran.', 'At 9:30 the tortoise won!'])
	})

	it('acts on the new speech after the Highlight takes another', () => {
		const first = new HighlightSpeech({ lang: 'en' })

		const next = new HighlightSpeech({ lang: 'en' })

		const tree = (speech: HighlightSpeech) => (
			<Highlight speech={speech}>
				<HighlightText text="The hare ran." />
			</Highlight>
		)

		const { container, rerender } = renderUI(tree(first))

		rerender(tree(next))

		pressAt(word(container, 'ran'), 1000)

		expect(next.spoken).toEqual([2, 2])

		expect(first.spoken).toBeNull()
	})

	it('lights the spoken word of a speech that the Highlight takes', () => {
		const shared = new HighlightSpeech({ lang: 'en' })

		const tree = (speech: HighlightSpeech) => (
			<Highlight speech={speech}>
				<HighlightText text="The hare ran." />
			</Highlight>
		)

		const other = renderUI(tree(shared))

		pressAt(word(other.container, 'ran'), 1000)

		const { container, rerender } = renderUI(tree(new HighlightSpeech({ lang: 'en' })))

		rerender(tree(shared))

		expect(lit(container)).toEqual(['ran'])
	})

	it('stops at the start when the reader presses the lit word', () => {
		const { container, speech } = renderSpeech()

		act(() => speech.play())

		boundary(0, 4, 4)

		pressAt(word(container, 'hare'), 1000)

		expect(speech.paused).toBe(true)

		expect(speech.spoken).toBeNull()

		expect(lit(container)).toEqual([])
	})
})
