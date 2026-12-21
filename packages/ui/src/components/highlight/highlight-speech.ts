import { claimSound, releaseSound } from '../../utilities/sounding-playback'
import type { HighlightRange } from './highlight-words'

/** Options for a {@link HighlightSpeech}. */
export type HighlightSpeechOptions = {
	/**
	 * The language of the text, as a BCP 47 tag such as `en` or `en-GB`. It picks
	 * the voice when `voice` names none.
	 *
	 * @defaultValue The `lang` of the document, else the language of the browser.
	 */
	lang?: string
	/** The name of the voice, as `SpeechSynthesisVoice.name` gives it. */
	voice?: string
	/**
	 * The speed of the speech, from 0.1 to 10.
	 *
	 * @defaultValue 1
	 */
	rate?: number
}

/**
 * One part of the text that a {@link HighlightSpeech} speaks: its text, and the
 * start and the end of each of its words in the text.
 *
 * @internal
 */
export type HighlightSpeechPart = {
	readonly text: string
	readonly spans: readonly HighlightRange[]
}

// The errors of an utterance that another speech, or the page, canceled.
const CANCELED = new Set(['canceled', 'interrupted'])

/** The speech synthesis of the browser, or `null` where the browser has none. */
function readSynthesis(): SpeechSynthesis | null {
	return typeof window !== 'undefined' && 'speechSynthesis' in window
		? window.speechSynthesis
		: null
}

/** Whether `voice` speaks the language `lang`, such as `en-US` for `en`. */
function canSpeak(voice: SpeechSynthesisVoice, lang: string): boolean {
	// Android writes `en_US` in place of `en-US`.
	const tag = voice.lang.replace('_', '-').toLowerCase()

	const want = lang.toLowerCase()

	return tag === want || tag.startsWith(`${want}-`)
}

/**
 * The voice for `options`: the voice that `voice` names, else a voice on the
 * device for the language, else none, so that the browser picks.
 *
 * @remarks A voice on the device comes first because an online voice, such as
 * a "Google" voice of Chrome, fires no word boundaries.
 */
function findVoice(
	voices: readonly SpeechSynthesisVoice[],
	lang: string,
	name: string | undefined,
): SpeechSynthesisVoice | undefined {
	if (name) {
		const named = voices.find((voice) => voice.name === name)

		if (named) return named
	}

	const local = voices.filter((voice) => voice.localService && canSpeak(voice, lang))

	return local.find((voice) => voice.default) ?? local[0]
}

/**
 * The words of `parts` inside the characters `from` to `to` of part `part`, as
 * indexes among the words of all parts, or `null` for no word.
 *
 * @remarks A boundary can fall in the space before a word, so a span with no
 * word gives the first word after it in the part.
 */
function spokenWords(
	parts: readonly HighlightSpeechPart[],
	part: number,
	from: number,
	to: number,
): HighlightRange | null {
	let offset = 0

	for (let index = 0; index < part; index++)
		offset += (parts[index] as HighlightSpeechPart).spans.length

	const spans = (parts[part] as HighlightSpeechPart).spans

	let first = -1

	let last = -1

	spans.forEach(([start, end], index) => {
		if (end <= from || (start >= to && start > from)) return

		if (first === -1) first = index

		last = index
	})

	if (first === -1) first = last = spans.findIndex(([start]) => start >= from)

	return first === -1 ? null : [offset + first, offset + last]
}

/** The part of the word at `index` among the words of all parts, and its index in the part. */
function findPart(
	parts: readonly HighlightSpeechPart[],
	index: number,
): [part: number, word: number] {
	let rest = index

	for (let part = 0; part < parts.length; part++) {
		const count = (parts[part] as HighlightSpeechPart).spans.length

		if (rest < count) return [part, rest]

		rest -= count
	}

	return [parts.length, 0]
}

/**
 * The speech of the text of a `Highlight`, through the speech synthesis of the
 * browser. Give it to the `speech` of a `Highlight`, which gives it the text of
 * each `HighlightText` part and lights each word that it speaks.
 *
 * @remarks The speech engine reports each word that it starts to speak, by its
 * place in the text (the `boundary` event of an utterance). Thus the lit word is
 * the word that the reader hears, with no time to align. Each part speaks as one
 * utterance, so a long text does not reach the limit of some engines on one
 * utterance. A pause stops the speech and keeps the word, and a play speaks from
 * that word again: some engines cancel on `speechSynthesis.pause()`, and the
 * pause of the browser acts on each speech of the page. A voice that reports no
 * word speaks with no lit word. The speech fires `play`, `pause`, `ended` after
 * the last part, `error` when the engine fails, and `word` when the spoken words
 * change.
 *
 * One playback of `ui` sounds at a time: a play pauses the `Audio` or the
 * speech that plays, and that one stays paused after this one ends.
 */
export class HighlightSpeech extends EventTarget {
	/** The language of the text, which picks the voice. */
	lang: string | undefined

	/** The name of the voice. */
	voice: string | undefined

	/** The speed of the speech. */
	rate: number

	#parts: readonly HighlightSpeechPart[] = []

	#spoken: HighlightRange | null = null

	// The word from which a play speaks: the word of the last boundary, seek, or
	// speak. It differs from the spoken words before the first boundary of a
	// speak, when no word is lit yet.
	#from = 0

	// The voice that last reported a word, by its URI (empty for the voice that
	// the browser picks), or `null` before the first report.
	#reporting: string | null = null

	#paused = true

	#voices: readonly SpeechSynthesisVoice[] = []

	// Stops the listener of the voices, or `null` while none listens.
	#listening: AbortController | null = null

	/**
	 * The utterances of the run. Each speak takes a new list, and a pause or a
	 * stop takes an empty one. Thus an event of an utterance that a cancel ended
	 * does nothing. The list also holds each utterance that waits in the queue of
	 * the engine. WebKit keeps only the utterance that it speaks now, so with no
	 * reference from the page, the garbage collector can take the script object
	 * of a later part. WebKit then speaks that part with no boundary and no end
	 * (WebKit 241678), so the lit word stays and the speech does not end.
	 *
	 * @fallback bug WebKit drops the listeners of a queued utterance that the page does not hold until enhanced
	 */
	#run: SpeechSynthesisUtterance[] = []

	constructor({ lang, voice, rate = 1 }: HighlightSpeechOptions = {}) {
		super()

		this.lang = lang

		this.voice = voice

		this.rate = rate
	}

	/** Whether the speech is paused. */
	get paused(): boolean {
		return this.#paused
	}

	/**
	 * The words that the speech speaks now, or at which it is paused, as the index
	 * of the first and of the last among the words of all parts. A speak keeps the
	 * word from which it starts when its voice has reported a word before.
	 * Otherwise the words are `null` until the engine reports the first word. They
	 * are also `null` after the speech ends or stops.
	 */
	get spoken(): readonly [first: number, last: number] | null {
		return this.#spoken
	}

	/**
	 * Speaks the text from the word at which the speech stopped: the last word
	 * that the engine reported, else the word of the last seek or speak, else the
	 * start. Call it from the event of a user gesture, because a browser speaks
	 * only after one.
	 */
	play(): void {
		if (!this.#paused) return

		const synthesis = readSynthesis()

		if (!synthesis) {
			this.#fire('error')

			return
		}

		this.#paused = false

		claimSound(this)

		this.#fire('play')

		this.#speak(synthesis, this.#from)
	}

	/**
	 * Stops the speech at its word: the last word that the engine reported, else
	 * the word from which it started to speak. A play speaks from that word.
	 */
	pause(): void {
		if (this.#paused) return

		this.#halt()
	}

	/** Stops the speech, and moves it to the start, with no spoken word. */
	stop(): void {
		this.pause()

		this.#rewind()
	}

	/**
	 * Moves the speech to the word at `index` among the words of all parts. While
	 * the speech plays, it speaks on from the word.
	 */
	seek(index: number): void {
		const [part] = findPart(this.#parts, index)

		if (part >= this.#parts.length) return

		this.#setSpoken([index, index])

		const synthesis = readSynthesis()

		if (!this.#paused && synthesis) this.#speak(synthesis, index)
	}

	/**
	 * Sets the text, as one part for each `HighlightText`, in reading order. A new
	 * text stops the speech at the start. It also reads the voices, so they are
	 * ready before the first play.
	 *
	 * @internal
	 */
	setParts(parts: readonly HighlightSpeechPart[]): void {
		this.#listen()

		if (samePartTexts(this.#parts, parts)) {
			this.#parts = parts

			return
		}

		this.stop()

		this.#parts = parts
	}

	/**
	 * Stops the speech, and stops the listener of the voices, so the page does not
	 * keep the speech after its `Highlight` unmounts.
	 *
	 * @internal
	 */
	detach(): void {
		this.stop()

		this.#listening?.abort()

		this.#listening = null
	}

	// Reads the voices now and at each change. Chrome starts to load its list at
	// the first read, and the list is empty until `voiceschanged`.
	#listen() {
		const synthesis = readSynthesis()

		if (this.#listening || !synthesis) return

		this.#listening = new AbortController()

		const read = () => {
			this.#voices = synthesis.getVoices()
		}

		read()

		synthesis.addEventListener('voiceschanged', read, { signal: this.#listening.signal })
	}

	// Cancels the queue, and speaks each part from the word at `index`.
	#speak(synthesis: SpeechSynthesis, index: number) {
		const run: SpeechSynthesisUtterance[] = []

		this.#run = run

		synthesis.cancel()

		this.#listen()

		this.#from = index

		const parts = this.#parts

		const [first, word] = findPart(parts, index)

		const lang = this.lang ?? (document.documentElement.lang || navigator.language)

		const voice = findVoice(this.#voices, lang, this.voice)

		const key = voice?.voiceURI ?? ''

		// The lit word is the word from which the speech starts, and the first
		// boundary lights it again. Thus it stays lit across a pause and a play,
		// with no blink. A voice that reported no word yet lights none until its
		// first boundary. Thus a word that a press lit does not stay lit while a
		// voice that reports no word speaks.
		if (this.#reporting !== key) this.#setSpoken(null)

		for (let part = first; part < parts.length; part++) {
			const { text, spans } = parts[part] as HighlightSpeechPart

			// The first part speaks from the word, so each index of its boundaries
			// counts from the start of the word.
			const offset = part === first ? (spans[word]?.[0] ?? 0) : 0

			const utterance = new SpeechSynthesisUtterance(text.slice(offset))

			utterance.lang = voice?.lang ?? lang

			if (voice) utterance.voice = voice

			utterance.rate = this.rate

			utterance.addEventListener('boundary', (event) => {
				if (run !== this.#run || event.name !== 'word') return

				this.#reporting = key

				const from = offset + event.charIndex

				const spoken = spokenWords(parts, part, from, from + (event.charLength || 0))

				if (spoken) this.#setSpoken(spoken)
			})

			utterance.addEventListener('error', (event) => {
				if (run !== this.#run) return

				// Another speech, or the page, canceled the queue. A cancel now would
				// also end the utterances of that speech.
				const canceled = CANCELED.has(event.error)

				this.#halt(!canceled)

				if (!canceled) this.#fire('error')
			})

			if (part === parts.length - 1) {
				utterance.addEventListener('end', () => {
					if (run !== this.#run) return

					this.#halt(false)

					this.#rewind()

					this.#fire('ended')
				})
			}

			run.push(utterance)

			synthesis.speak(utterance)
		}

		// No part to speak ends the speech at once.
		if (first >= parts.length) {
			this.#halt(false)

			this.#rewind()

			this.#fire('ended')
		}
	}

	// Stops the run, cancels the queue when `cancel`, and fires `pause`.
	#halt(cancel = true) {
		this.#run = []

		if (cancel) readSynthesis()?.cancel()

		this.#paused = true

		releaseSound(this)

		this.#fire('pause')
	}

	// Moves the speech to the start, with no spoken word.
	#rewind() {
		this.#from = 0

		this.#setSpoken(null)
	}

	#setSpoken(spoken: HighlightRange | null) {
		if (spoken) this.#from = spoken[0]

		if (sameRange(this.#spoken, spoken)) return

		this.#spoken = spoken

		this.#fire('word')
	}

	#fire(type: string) {
		this.dispatchEvent(new Event(type))
	}
}

/** Whether two ranges hold the same words. */
function sameRange(a: HighlightRange | null, b: HighlightRange | null): boolean {
	if (!(a && b)) return a === b

	return a[0] === b[0] && a[1] === b[1]
}

/** Whether two lists of parts hold the same texts in the same order. */
function samePartTexts(
	a: readonly HighlightSpeechPart[],
	b: readonly HighlightSpeechPart[],
): boolean {
	return a.length === b.length && a.every((part, index) => part.text === b[index]?.text)
}
