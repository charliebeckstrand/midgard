/** A read whose answer the test sends when it needs it. */
export function deferred<Data>() {
	let resolve: (data: Data) => void = () => {}

	const promise = new Promise<Data>((answer) => {
		resolve = answer
	})

	return { promise, resolve }
}
