/**
 * Makes a queue that starts at most one request in each `interval`, in
 * milliseconds. The function that it gives resolves when a request can start.
 *
 * @remarks The newest request starts first. A reader who types waits for the
 * last text that they typed, not for the answers to the earlier ones.
 */
export function createRequestQueue(interval: number): () => Promise<void> {
	const waiting: (() => void)[] = []

	let resting = false

	const startNext = () => {
		const start = waiting.pop()

		resting = start !== undefined

		if (start === undefined) return

		start()

		setTimeout(startNext, interval)
	}

	return () =>
		new Promise((resolve) => {
			waiting.push(resolve)

			if (!resting) startNext()
		})
}
