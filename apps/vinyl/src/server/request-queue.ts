/** Who waits for the answer of a request: a `reader`, or no one, for a request in the `background`. */
export type Priority = 'reader' | 'background'

/**
 * Makes a queue that starts at most one request in each `interval`, in
 * milliseconds. The function that it gives resolves when a request can start.
 *
 * @remarks The newest request starts first. A reader who types waits for the
 * last text that they typed, not for the answers to the earlier ones. A request
 * in the background starts only when no reader waits.
 */
export function createRequestQueue(interval: number): (priority: Priority) => Promise<void> {
	const waiting: Record<Priority, (() => void)[]> = { reader: [], background: [] }

	let resting = false

	const startNext = () => {
		const start = waiting.reader.pop() ?? waiting.background.pop()

		resting = start !== undefined

		if (start === undefined) return

		start()

		setTimeout(startNext, interval)
	}

	return (priority) =>
		new Promise((resolve) => {
			waiting[priority].push(resolve)

			if (!resting) startNext()
		})
}
