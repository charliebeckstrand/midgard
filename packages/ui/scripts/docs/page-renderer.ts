import type { ChildProcess } from 'node:child_process'
import { fork } from 'node:child_process'
import path from 'node:path'
import { noop } from '../../src/utilities/noop.ts'

/** Renders pages of the docs build for the address of a request, from {@link createPageRenderer}. */
export type PageRenderer = {
	/**
	 * The HTML of the page at `target`, a path with its search, or `undefined`
	 * when the renderer cannot give it in time.
	 */
	renderPage: (target: string) => Promise<string | undefined>
	/** Stops the worker process. */
	close: () => void
}

/**
 * The longest time that a page waits for the pages before it, for the start of
 * a worker, and for its render, each in milliseconds. It stops a render that
 * does not end. A slow processor can use seconds for one page, so the limit is
 * much longer than a reader waits (`picks.ts`).
 */
const MAX_TIME = 5000

/** The most pages that render or wait. */
const MAX_PAGES = 8

/** The most memory for the old objects of the worker, in megabytes. */
const MAX_MEMORY = 128

// The worker has the extension of this module: `renderer.ts` in the
// repository, and `renderer.js` in the image (`vite.docs-renderer.config.ts`).
const WORKER = path.join(import.meta.dirname, `renderer${path.extname(import.meta.filename)}`)

/** The first of `wait` and `time` milliseconds. The time gives `undefined`. */
export async function within<T>(wait: Promise<T>, time: number): Promise<T | undefined> {
	let timer: ReturnType<typeof setTimeout> | undefined

	const end = new Promise<undefined>((resolve) => {
		timer = setTimeout(() => resolve(undefined), time)
	})

	return Promise.race([wait, end]).finally(() => clearTimeout(timer))
}

/**
 * A renderer of the server bundle at `bundle`, which `docs:build` writes.
 *
 * The address of a request can ask for a page that is slow or large to render,
 * such as a rating with a million stars. Thus the pages render in a process
 * of their own, the worker, and the server continues to answer. A worker
 * thread is not sufficient: when it has no more memory, it can end the process
 * of the server. The worker renders one page at a time. A render that takes too
 * long or too much memory ends the worker, and a new one starts.
 * A page past {@link MAX_PAGES} does not wait, and a page that waits past
 * `time` does not render. In each of these cases, the renderer gives
 * `undefined`, and the server sends the page of the build.
 */
export function createPageRenderer(bundle: string, time = MAX_TIME): PageRenderer {
	const start = () => {
		const worker = fork(WORKER, [bundle], {
			env: { ...process.env, NODE_ENV: 'production' },
			// A small space for new objects keeps the memory of the process low.
			execArgv: [`--max-old-space-size=${MAX_MEMORY}`, '--max-semi-space-size=4'],
		})

		// An idle worker does not keep the server alive.
		worker.unref()

		worker.channel?.unref()

		// A worker that does not start also ends, and `next` reads the end.
		worker.on('error', noop)

		return { worker, ready: next(worker) }
	}

	let current = start()

	let last: Promise<unknown> = Promise.resolve()

	let count = 0

	let closed = false

	const run = async (target: string): Promise<string | undefined> => {
		if (closed) return undefined

		const { worker, ready } = current

		// A worker that still starts is not at fault, so it continues.
		const state = await within(ready, time)

		if (state === undefined) return undefined

		const answer = state.ended ? state : await within(ask(worker, target), time)

		if (answer && !answer.ended)
			return typeof answer.message === 'string' ? answer.message : undefined

		if (closed) return undefined

		// The log of the service shows a worker that ends again and again.
		console.warn(`docs: the renderer ended at ${target.slice(0, 200)}`)

		worker.kill('SIGKILL')

		// The next worker starts now, so it can be ready at the next request.
		current = start()

		return undefined
	}

	return {
		renderPage: (target) => {
			if (count >= MAX_PAGES) return Promise.resolve(undefined)

			count++

			// A page that waits too long leaves, and the pages before it continue.
			const page = within(
				last.then(() => true),
				time,
			)
				.then((turn) => (turn ? run(target) : undefined))
				.finally(() => count--)

			// The queue keeps no page, because it holds each result for the next one.
			last = Promise.allSettled([last, page]).then(noop)

			return page
		},
		close: () => {
			closed = true

			current.worker.kill('SIGKILL')
		},
	}
}

/** What a worker does next: it sends a message, or it ends. */
type Next = { ended: false; message: unknown } | { ended: true }

/** The next message of `worker`, or its end. */
function next(worker: ChildProcess): Promise<Next> {
	return new Promise((resolve) => {
		const onMessage = (message: unknown) => {
			worker.off('exit', onExit)

			resolve({ ended: false, message })
		}

		const onExit = () => {
			worker.off('message', onMessage)

			resolve({ ended: true })
		}

		worker.once('message', onMessage)

		worker.once('exit', onExit)
	})
}

/** The answer of `worker` to `target`. A worker that ended before gives its end. */
function ask(worker: ChildProcess, target: string): Promise<Next> {
	if (!worker.connected) return Promise.resolve({ ended: true })

	const answer = next(worker)

	worker.send(target)

	return answer
}
