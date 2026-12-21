import { vi } from 'vitest'

/** A source node of the stub, which records how the playback started and stopped it. */
export type StubAudioSource = {
	buffer: { duration: number } | null
	onended: (() => void) | null
	/** The context time and the offset of the start, or `undefined` before the start. */
	started: { when: number; offset: number } | undefined
	stopped: boolean
	connect(): void
	disconnect(): void
	start(when: number, offset: number): void
	stop(): void
}

/** The control of the Web Audio stub that {@link stubWebAudio} gives. */
export type StubWebAudio = {
	/** The sources that the playback started, in order. */
	readonly sources: StubAudioSource[]
	/** The number of contexts that the playback made. */
	readonly made: number
	/** The number of contexts that the playback closed. */
	readonly closed: number
	/** The number of times that the playback suspended a context. */
	readonly suspended: number
	/** Sets the context time, in seconds. */
	setTime(time: number): void
	/** Sets the time, in seconds, that the sound takes to reach the speaker. */
	setLatency(latency: number): void
	/** Makes each later decode fail. */
	failDecode(): void
	/** Makes each later resume fail, as a browser does for a play with no gesture. */
	refuseResume(): void
	/** Makes each later fetch answer with `status`, which is not OK. */
	failFetch(status: number): void
	/**
	 * Holds the output time at its value now, as between two buffers that go to
	 * the speaker, or lets it follow the context time again with `false`.
	 */
	holdOutput(hold?: boolean): void
	/** Sets the state of the last context, and fires `statechange`, as the system does. */
	setState(state: AudioContextState): void
}

/**
 * Stubs `fetch`, `AudioContext`, and `OfflineAudioContext`, which jsdom does not have, for the
 * playback of an `Audio`. Each decode gives an audio of `duration` seconds.
 * The output timestamp gives the context time less the latency, so the heard
 * time stays behind the context time by the latency. A negative latency gives
 * an output time past the context time.
 */
export function stubWebAudio(duration: number): StubWebAudio {
	let time = 0

	let latency = 0

	let decodes = true

	let resumes = true

	let status = 200

	let last: StubAudioContext | undefined

	let held: number | undefined

	const output = () => held ?? Math.max(0, time - latency)

	const control = {
		sources: [] as StubAudioSource[],
		made: 0,
		closed: 0,
		suspended: 0,
		setTime(next: number) {
			time = next
		},
		setLatency(next: number) {
			latency = next
		},
		failDecode() {
			decodes = false
		},
		refuseResume() {
			resumes = false
		},
		failFetch(next: number) {
			status = next
		},
		holdOutput(hold = true) {
			held = hold ? output() : undefined
		},
		setState(state: AudioContextState) {
			if (!last) return

			last.state = state

			last.dispatchEvent(new Event('statechange'))
		},
	}

	class StubAudioContext extends EventTarget {
		state: AudioContextState = 'running'

		constructor() {
			super()

			last = this

			control.made++
		}

		destination = {}

		baseLatency = 0

		outputLatency = 0

		get currentTime() {
			return time
		}

		getOutputTimestamp() {
			return { contextTime: output(), performanceTime: performance.now() }
		}

		resume() {
			if (!resumes) return Promise.reject(new DOMException('No gesture', 'NotAllowedError'))

			return this.#change('running')
		}

		suspend() {
			control.suspended++

			return this.#change('suspended')
		}

		// A browser changes the state after the call, and then fires
		// `statechange`.
		#change(state: AudioContextState) {
			return Promise.resolve().then(() => {
				if (this.state === state) return

				this.state = state

				this.dispatchEvent(new Event('statechange'))
			})
		}

		close() {
			control.closed++

			return Promise.resolve()
		}

		createBufferSource(): StubAudioSource {
			const source: StubAudioSource = {
				buffer: null,
				onended: null,
				started: undefined,
				stopped: false,
				connect() {},
				disconnect() {},
				start(when, offset) {
					source.started = { when, offset }
				},
				stop() {
					source.stopped = true
				},
			}

			control.sources.push(source)

			return source
		}
	}

	class StubOfflineAudioContext {
		decodeAudioData() {
			return decodes ? Promise.resolve({ duration }) : Promise.reject(new Error('Bad audio'))
		}
	}

	vi.stubGlobal('AudioContext', StubAudioContext)

	vi.stubGlobal('OfflineAudioContext', StubOfflineAudioContext)

	vi.stubGlobal(
		'fetch',
		vi.fn(() =>
			Promise.resolve({
				ok: status >= 200 && status < 300,
				status,
				arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
			}),
		),
	)

	return control
}
