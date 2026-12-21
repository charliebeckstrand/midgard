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
	/** The number of contexts that the playback closed. */
	readonly closed: number
	/** Sets the context time, in seconds. */
	setTime(time: number): void
	/** Sets the time, in seconds, that the sound takes to reach the speaker. */
	setLatency(latency: number): void
	/** Makes each later decode fail. */
	failDecode(): void
}

/**
 * Stubs `fetch` and `AudioContext`, which jsdom does not have, for the
 * playback of an `Audio`. Each decode gives an audio of `duration` seconds.
 * The output timestamp gives the context time less the latency, so the heard
 * time stays behind the context time by the latency.
 */
export function stubWebAudio(duration: number): StubWebAudio {
	let time = 0

	let latency = 0

	let decodes = true

	const control = {
		sources: [] as StubAudioSource[],
		closed: 0,
		setTime(next: number) {
			time = next
		},
		setLatency(next: number) {
			latency = next
		},
		failDecode() {
			decodes = false
		},
	}

	class StubAudioContext {
		destination = {}

		baseLatency = 0

		outputLatency = 0

		get currentTime() {
			return time
		}

		getOutputTimestamp() {
			return { contextTime: Math.max(0, time - latency), performanceTime: performance.now() }
		}

		resume() {
			return Promise.resolve()
		}

		close() {
			control.closed++

			return Promise.resolve()
		}

		decodeAudioData() {
			return decodes ? Promise.resolve({ duration }) : Promise.reject(new Error('Bad audio'))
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

	vi.stubGlobal('AudioContext', StubAudioContext)

	vi.stubGlobal(
		'fetch',
		vi.fn(() =>
			Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }),
		),
	)

	return control
}
