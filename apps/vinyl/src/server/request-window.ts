/** Who waits for the answer of a request: a `reader`, or no one, for a request in the `background`. */
export type Priority = 'reader' | 'background'

/**
 * Makes a queue that starts at most `limit` requests in each `span`, in
 * milliseconds, at any point in time. The function that it gives resolves when
 * a request can start.
 *
 * @remarks The newest request starts first. A reader who types waits for the
 * last text that they typed, not for the answers to the earlier ones. A request
 * in the background starts only when no reader waits.
 */
export function createRequestWindow(
	limit: number,
	span: number,
): (priority: Priority) => Promise<void> {
	const waiting: Record<Priority, (() => void)[]> = { reader: [], background: [] }

	/** The requests that started in the last `span`. */
	let started = 0

	const startNext = () => {
		if (started === limit) return

		const start = waiting.reader.pop() ?? waiting.background.pop()

		if (start === undefined) return

		started += 1

		setTimeout(() => {
			started -= 1

			startNext()
		}, span)

		start()
	}

	return (priority) =>
		new Promise((resolve) => {
			waiting[priority].push(resolve)

			startNext()
		})
}
