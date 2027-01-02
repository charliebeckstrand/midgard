/** Who waits for the answer of a request: a `reader`, or no one, for a request in the `background`. */
export type Priority = 'reader' | 'background'

/** The queue of {@link createRequestWindow}. */
export type RequestWindow = {
	/** Resolves when a request can start. */
	nextTurn: (priority: Priority, signal?: AbortSignal) => Promise<void>
	/** Whether a request can start now and leave at least `kept` requests of the span. */
	hasTurns: (kept: number) => boolean
	/** Whether no request waits, and none started in the last span. */
	isIdle: () => boolean
}

/**
 * Makes a queue that starts at most `limit` requests in each `span`, in
 * milliseconds, at any point in time. A cancelled request leaves the queue without a turn.
 *
 * @remarks The newest request starts first. A reader who types waits for the
 * last text that they typed, not for the answers to the earlier ones. A request
 * in the background starts only when no reader waits, and it leaves the last
 * `kept` requests of the span to the readers.
 */
export function createRequestWindow(limit: number, span: number, kept: number): RequestWindow {
	const waiting: Record<Priority, (() => void)[]> = { reader: [], background: [] }

	/** The requests that started in the last `span`. */
	let started = 0

	const startNext = () => {
		if (started === limit) return

		const start =
			waiting.reader.pop() ?? (started < limit - kept ? waiting.background.pop() : undefined)

		if (start === undefined) return

		started += 1

		setTimeout(() => {
			started -= 1

			startNext()
		}, span)

		start()
	}

	const hasTurns = (left: number) => started < limit - left

	// A request waits only while others of the span started.
	const isIdle = () => started === 0

	const nextTurn: RequestWindow['nextTurn'] = (priority, signal) =>
		new Promise((resolve, reject) => {
			signal?.throwIfAborted()

			const queue = waiting[priority]

			const start = () => {
				signal?.removeEventListener('abort', cancel)

				resolve()
			}

			const cancel = () => {
				queue.splice(queue.indexOf(start), 1)

				reject(signal?.reason)
			}

			signal?.addEventListener('abort', cancel, { once: true })

			queue.push(start)

			startNext()
		})

	return { nextTurn, hasTurns, isIdle }
}
