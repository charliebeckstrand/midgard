import { clamp } from '../../utilities/clamp'
import { noop } from '../../utilities/noop'
import { claimSound, releaseSound } from '../../utilities/sounding-playback'

// The sample rate of the decoded audio. A context of another rate resamples it
// when it plays. 48 kHz is the rate of the output of most phones.
const DECODE_RATE = 48_000

// The audio session of Safari 17 and later. The DOM types do not have it yet.
type AudioSessionNavigator = Navigator & { audioSession?: { type: string } }

/**
 * The playback of an `Audio`, which its ref gives. It plays the decoded audio
 * through Web Audio, and it has the part of `HTMLMediaElement` that a reader
 * of the time uses: `currentTime`, `duration`, `paused`, `play()`, `pause()`,
 * and the media events. Thus a `Highlight` takes it as its `media`.
 *
 * @remarks `currentTime` is the time of the sound that the reader hears now.
 * Web Audio gives the context time of the sample at the speaker
 * (`getOutputTimestamp`), and the playback knows the context time at which
 * its source started. Thus, after `play()`, the time stays at its start
 * until the first sample is audible. A media element starts its time before
 * the sound in some browsers, such as Safari on iOS.
 *
 * The playback fetches and decodes all of the audio before it plays, so a
 * `src` from another origin needs CORS. It fires `emptied` when it loads a
 * new `src`, `loadedmetadata` and `durationchange` when the audio is decoded,
 * `play` at once on `play()`, `playing` when the first sample is audible,
 * `pause`, `seeked`, `ended`, and `error`.
 *
 * One playback of `ui` sounds at a time: a play pauses the `Audio` or the
 * `HighlightSpeech` that plays, and that one stays paused after this one ends.
 */
export class AudioPlayback extends EventTarget {
	#context: AudioContext | null = null

	#buffer: AudioBuffer | null = null

	// The decoded audio of the last `load`, or `null` when it did not decode.
	#ready: Promise<AudioBuffer | null> = Promise.resolve(null)

	#load: AbortController | null = null

	#source: AudioBufferSourceNode | null = null

	// The time of the audio at which the source starts, or the time of a pause.
	#offset = 0

	// The context time at which the source starts. It has no value while no
	// source plays, such as while a play waits for the audio.
	#startAt: number | undefined

	#paused = true

	// The heard time since the source started, which only goes forward.
	#elapsed = 0

	// The last output time of the context, and the `performance` time at which
	// the playback first read it.
	#output = { time: Number.NaN, at: 0 }

	// Each play takes a new number, and a pause takes another. A play that a
	// pause ends while it waits for the audio thus does not start a source.
	#run = 0

	#frame = 0

	// The number of resumes of the context that the playback waits for. While
	// one waits, a state that is not `running` comes from a suspend of a pause
	// before, not from the system.
	#resuming = 0

	/** Whether the audio is paused. */
	get paused(): boolean {
		return this.#paused
	}

	/** The length of the audio in seconds, or `NaN` before it is decoded. */
	get duration(): number {
		return this.#buffer?.duration ?? Number.NaN
	}

	/** The time, in seconds, of the sound that the reader hears now. */
	get currentTime(): number {
		const context = this.#context

		if (this.#paused || this.#startAt === undefined || !context) return this.#offset

		// The time does not go back while the source plays, so a word that lit
		// stays lit until the time passes it.
		this.#elapsed = Math.max(this.#elapsed, this.#heardTime(context) - this.#startAt)

		return Math.min(
			this.#offset + this.#elapsed,
			this.#buffer?.duration ?? Number.POSITIVE_INFINITY,
		)
	}

	/** Moves the audio to `time`. While the audio plays, it plays on from there. */
	set currentTime(time: number) {
		const end = this.#buffer?.duration ?? Number.POSITIVE_INFINITY

		this.#offset = clamp(time, 0, end)

		const buffer = this.#buffer

		// A play that waits for the audio starts from the new time.
		if (this.#source && buffer) {
			this.#stopSource()

			this.#start(buffer)
		}

		this.#fire('seeked')
	}

	/** Fetches and decodes the audio at `src`. It stops the audio before. */
	load(src: string): void {
		this.dispose()

		const controller = new AbortController()

		this.#load = controller

		// An offline context decodes the audio, so the load makes no audio
		// output. iOS lets only a context that a gesture makes play sound
		// ({@link AudioPlayback.play}).
		const decoder = new OfflineAudioContext(1, 1, DECODE_RATE)

		this.#ready = fetch(src, { signal: controller.signal })
			.then((response) => {
				if (!response.ok) throw new Error(`Failed to fetch audio (${response.status})`)

				return response.arrayBuffer()
			})
			.then((data) => decoder.decodeAudioData(data))
			.then((buffer) => {
				if (controller.signal.aborted) return null

				this.#buffer = buffer

				this.#fire('loadedmetadata')

				this.#fire('durationchange')

				return buffer
			})
			.catch(() => {
				if (!controller.signal.aborted) this.#fire('error')

				return null
			})
	}

	/**
	 * Plays the audio from its time. Call it from the event of a user gesture,
	 * because a browser starts audio only after one. The promise rejects when
	 * the audio cannot play, such as when it did not decode.
	 */
	async play(): Promise<void> {
		if (!this.#paused) return

		const run = ++this.#run

		this.#paused = false

		this.#startAt = undefined

		claimSound(this)

		this.#fire('play')

		// iOS plays Web Audio only from a context that a gesture makes and
		// resumes, and a source that the gesture starts. Thus each step that it
		// can do at once is in the gesture, before the first wait.
		const context = this.#ensureContext()

		this.#resuming++

		const resumed = context
			.resume()
			.then(
				() => true,
				() => false,
			)
			.finally(() => {
				this.#resuming--
			})

		const buffer = this.#buffer ?? (await this.#ready)

		if (run !== this.#run) return

		if (!buffer) {
			this.#halt()

			throw new DOMException('The audio cannot play.', 'NotSupportedError')
		}

		// A play at the end starts again from the start, as a media element does.
		if (this.#offset >= buffer.duration) this.#offset = 0

		this.#start(buffer)

		// A browser can refuse the resume, such as for a play with no gesture.
		if (!(await resumed) && run === this.#run) {
			this.#halt()

			throw new DOMException('The audio cannot play.', 'NotAllowedError')
		}
	}

	/** Pauses the audio at the time that the reader hears. */
	pause(): void {
		if (this.#paused) return

		this.#offset = this.currentTime

		this.#halt()
	}

	/**
	 * Stops the audio, stops the load, and closes the audio context. It fires
	 * `pause` at the heard time, and then `emptied`.
	 */
	dispose(): void {
		// The pause reads the time while the buffer still caps it at the end.
		this.pause()

		this.#load?.abort()

		this.#load = null

		this.#buffer = null

		this.#ready = Promise.resolve(null)

		this.#context?.close().catch(noop)

		this.#context = null

		// The audio is gone, so the time and the length are too.
		this.#offset = 0

		this.#fire('emptied')
	}

	/**
	 * The context time of the sample that the speaker plays now.
	 *
	 * @remarks The `contextTime` of `getOutputTimestamp` moves in steps, one for
	 * each buffer that goes to the speaker. A step can be longer than a short
	 * word, so the time between two steps moves on with the `performance` time
	 * since the playback read the last step. It does not use the
	 * `performanceTime` of the timestamp, because WebKit gives that time on
	 * another clock. The time is not after the time that the context renders.
	 */
	#heardTime(context: AudioContext): number {
		const time = context.getOutputTimestamp().contextTime ?? 0

		const now = performance.now()

		if (time !== this.#output.time) this.#output = { time, at: now }

		return Math.min(time + (now - this.#output.at) / 1000, context.currentTime)
	}

	#ensureContext(): AudioContext {
		if (this.#context) return this.#context

		// On iOS, the silent switch mutes the default audio session. The type is
		// set before the context exists, because a change of the type while a
		// context exists interrupts that context.
		const session = (navigator as AudioSessionNavigator).audioSession

		if (session) session.type = 'playback'

		const context = new AudioContext()

		// The system can stop the context while the audio plays, such as for a
		// call on iOS or a page in the background. The playback then pauses at
		// the heard time, as a media element does.
		context.addEventListener('statechange', () => {
			if (
				context === this.#context &&
				this.#source &&
				this.#resuming === 0 &&
				context.state !== 'running'
			)
				this.pause()
		})

		this.#context = context

		return context
	}

	// Starts a source at the time of the audio, now.
	#start(buffer: AudioBuffer) {
		const context = this.#ensureContext()

		const source = context.createBufferSource()

		source.buffer = buffer

		source.connect(context.destination)

		source.onended = () => {
			if (this.#source !== source) return

			this.#offset = buffer.duration

			this.#halt()

			this.#fire('ended')
		}

		this.#startAt = context.currentTime

		this.#elapsed = 0

		this.#output = { time: Number.NaN, at: 0 }

		source.start(this.#startAt, this.#offset)

		this.#source = source

		this.#watch(this.#run, this.#offset)
	}

	// Fires `playing` on the first frame at which the sound passes `from`.
	#watch(run: number, from: number) {
		cancelAnimationFrame(this.#frame)

		const tick = () => {
			if (run !== this.#run || this.#paused) return

			if (this.currentTime > from) this.#fire('playing')
			else this.#frame = requestAnimationFrame(tick)
		}

		this.#frame = requestAnimationFrame(tick)
	}

	// Stops the source and the play that waits, suspends the context, and
	// fires `pause`.
	#halt() {
		this.#run++

		this.#stopSource()

		// On iOS, a running context holds the audio output of the page, also
		// while it plays nothing. Other audio, such as speech synthesis, then
		// interrupts it or is interrupted by it. A suspended context holds no
		// output, and the next play resumes it.
		this.#context?.suspend().catch(noop)

		cancelAnimationFrame(this.#frame)

		this.#paused = true

		releaseSound(this)

		this.#fire('pause')
	}

	#stopSource() {
		const source = this.#source

		this.#source = null

		this.#startAt = undefined

		if (!source) return

		source.onended = null

		source.stop()

		source.disconnect()
	}

	#fire(type: string) {
		this.dispatchEvent(new Event(type))
	}
}
