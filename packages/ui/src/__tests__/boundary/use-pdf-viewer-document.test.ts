import { act, renderHook, waitFor } from '@testing-library/react'
import { createElement, useEffect } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

const getDocumentMock = vi.fn()

// Shape only; `beforeEach` sets workerSrc, which resolveWorker() reads after workerPort.
const globalWorkerOptions: { workerPort: object | null; workerSrc: string } = {
	workerPort: null,
	workerSrc: '',
}

/** The worker that pdf.js keeps for each port. */
const portWorkers = new WeakMap<object, object>()

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
	GlobalWorkerOptions: globalWorkerOptions,
	getDocument: (...args: unknown[]) => getDocumentMock(...args),
	PDFWorker: {
		create: ({ port }: { port: object }) => {
			const worker = portWorkers.get(port) ?? { port }

			portWorkers.set(port, worker)

			return worker
		},
	},
}))

import {
	ensureDocumentLoad,
	resetDocumentCache,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import { pageLabel } from '../../components/pdf-viewer/pdf-viewer-messages'
import {
	usePdfViewerDocument,
	usePdfViewerDocumentFocus,
} from '../../components/pdf-viewer/use-pdf-viewer-document'
import { intlEn } from '../../primitives/intl/intl-catalog'
import { deferred } from '../helpers/deferred'
import { tick } from '../helpers/frames'
import { seedDocument } from '../helpers/pdf-document'

beforeEach(() => {
	getDocumentMock.mockReset()

	// Pre-sets workerSrc, so resolveWorker() defers to it and constructs nothing: jsdom has
	// no Worker, and pdf.js pre-sets workerSrc itself under Node, which is what these
	// tests run on.
	globalWorkerOptions.workerSrc = 'mock-worker'

	globalWorkerOptions.workerPort = null

	vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock')

	vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})

afterEach(() => {
	// Module state outlives a `renderHook`, so without this one case's resident document is
	// the next one's surprise cache hit.
	resetDocumentCache()

	for (const link of document.head.querySelectorAll('link[rel="preload"]')) link.remove()
})

// The fetch-error, fetch-throw and render paths are omitted pending a rewrite that doesn't
// depend on the real async lifecycle. The open is covered below, against a pdf.js stand-in.

describe('usePdfViewerDocument', () => {
	it('returns the empty initial state, with no pending load, when no src is provided', () => {
		const { result } = renderHook(() => usePdfViewerDocument(undefined))

		expect(result.current.pages).toEqual([])

		expect(result.current.documentUrl).toBeNull()

		expect(result.current.loading).toBe(false)

		expect(result.current.error).toBeNull()

		expect(result.current.pending).toBe(false)
	})

	/*
	 * The load starts in an effect, so the first render of a cold `src` reads the empty snapshot.
	 * That render must not read as a settled document with no pages.
	 */
	it('reports a cold src as pending on its first render', () => {
		// Never settles, so the effect's load stays in flight and drives no pdf.js work.
		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise<Response>(() => {})),
		)

		const renders: ReturnType<typeof usePdfViewerDocument>[] = []

		renderHook(() => {
			const state = usePdfViewerDocument('/cold.pdf')

			renders.push(state)

			return state
		})

		expect(renders[0]?.pending).toBe(true)

		expect(renders[0]?.loading).toBe(false)
	})

	it('resets to the empty state when src is removed after a value', () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 500 })))

		const { result, rerender } = renderHook(
			({ src }: { src: string | undefined }) => usePdfViewerDocument(src),
			{ initialProps: { src: '/a.pdf' as string | undefined } },
		)

		rerender({ src: undefined })

		expect(result.current.pages).toEqual([])

		expect(result.current.documentUrl).toBeNull()

		expect(result.current.loading).toBe(false)
	})
})

/**
 * What parking a panel does to the viewer, and what it must now cost.
 *
 * A panel that parks by *closing* (`Overlay` gates its portal on `open`) unmounts its
 * children, the viewer with them. These cases stand in for that: a mount, an unmount, and a
 * mount again on the same `src`.
 *
 * The document is seeded through the cache's own loader seam rather than by letting the hook
 * rasterize one, because CONVENTIONS §10.3 rules out driving pdf.js in a test, and because it
 * is unnecessary here. A cache hit never enters the pdf.js path at all, so the path under test
 * is reachable without it, which is the whole property being asserted.
 */
describe('usePdfViewerDocument · parked and restored', () => {
	it('paints a resident document on its first render, fetching nothing', async () => {
		const fetchMock = vi.fn()

		vi.stubGlobal('fetch', fetchMock)

		await seedDocument('/invoice.pdf')

		const { result } = renderHook(() => usePdfViewerDocument('/invoice.pdf'))

		// On the *first* render, not after an effect: an effect-based read would paint one
		// frame of the loading skeleton, which is the rebuild a reviewer was watching.
		expect(result.current.pages.map((page) => page.src)).toEqual(['blob:page-1'])

		expect(result.current.documentUrl).toBe('blob:doc')

		expect(result.current.loading).toBe(false)

		expect(result.current.pending).toBe(false)

		expect(fetchMock).not.toHaveBeenCalled()
	})

	/*
	 * A load that rasterized no page settles with the same shape as the empty snapshot. Only the
	 * identity tells them apart. A `pending` test on the shape shows the skeleton for ever here.
	 */
	it('reports a settled load with no pages as not pending', async ({ signal }) => {
		ensureDocumentLoad('/blank.pdf', () => Promise.resolve())

		await tick()

		signal.throwIfAborted()

		// The mount retries a zero-page document. A fetch that never settles holds that retry.
		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise<Response>(() => {})),
		)

		const renders: ReturnType<typeof usePdfViewerDocument>[] = []

		renderHook(() => {
			const state = usePdfViewerDocument('/blank.pdf')

			renders.push(state)

			return state
		})

		expect(renders[0]?.pages).toEqual([])

		expect(renders[0]?.pending).toBe(false)
	})

	it('survives an unmount and remount without re-fetching or re-rasterizing', async () => {
		const fetchMock = vi.fn()

		vi.stubGlobal('fetch', fetchMock)

		await seedDocument('/invoice.pdf')

		const first = renderHook(() => usePdfViewerDocument('/invoice.pdf'))

		expect(first.result.current.pages).toHaveLength(1)

		// The park.
		first.unmount()

		// The maximize.
		const second = renderHook(() => usePdfViewerDocument('/invoice.pdf'))

		expect(second.result.current.pages.map((page) => page.src)).toEqual(['blob:page-1'])

		expect(second.result.current.loading).toBe(false)

		expect(fetchMock).not.toHaveBeenCalled()

		// The pages a park did not throw away are the same objects, so per-page rotation and
		// the context memo both hold across the round trip.
		expect(second.result.current.pages).toBe(first.result.current.pages)
	})

	it('does not revoke the page images an unmount leaves behind', async () => {
		vi.stubGlobal('fetch', vi.fn())

		await seedDocument('/invoice.pdf')

		const { unmount } = renderHook(() => usePdfViewerDocument('/invoice.pdf'))

		unmount()

		// The cleanup used to revoke every blob URL it had created, which is what made the
		// maximize rebuild the scan. Eviction is the only thing that frees them now.
		expect(globalThis.URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:page-1')
	})
})

/**
 * A pdf.js document stand-in with `numPages` pages of 612 by 792 points and the given labels.
 *
 * Only the members that the open reads: the pages, their sizes, and the labels.
 */
function makeDocument(numPages: number, labels: string[] | null) {
	const page = {
		getViewport: ({ scale }: { scale: number }) => ({ width: 612 * scale, height: 792 * scale }),
	}

	const doc = {
		numPages,
		getPage: () => Promise.resolve(page),
		getPageLabels: () => Promise.resolve(labels),
	}

	return { promise: Promise.resolve(doc), destroy: () => Promise.resolve() }
}

/**
 * Mounts the hook on `src`, and gives the page labels once the document opens with `count` pages.
 *
 * Waits for the open itself, not for a fixed number of ticks: the load passes a dynamic import,
 * a fetch and the pdf.js promises before it publishes the slots.
 */
async function openLabels(src: string, count: number) {
	vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Uint8Array([37, 80, 68, 70]))))

	const { result } = renderHook(() => usePdfViewerDocument(src))

	await waitFor(() => expect(result.current.pages).toHaveLength(count))

	return result.current.pages.map((page, index) => pageLabel(intlEn, page, index + 1))
}

describe('usePdfViewerDocument · page labels', () => {
	it("labels each page with the document's own page label", async () => {
		getDocumentMock.mockReturnValue(makeDocument(3, ['iv', 'v', 'A-1']))

		expect(await openLabels('/labelled.pdf', 3)).toEqual(['Page iv', 'Page v', 'Page A-1'])
	})

	it('labels each page with its number when the document has no page labels', async () => {
		getDocumentMock.mockReturnValue(makeDocument(2, null))

		expect(await openLabels('/plain.pdf', 2)).toEqual(['Page 1', 'Page 2'])
	})

	// A label range with no style and no prefix gives an empty label (ISO 32000-1, 12.4.2).
	it('labels a page with its number when its page label is empty', async () => {
		getDocumentMock.mockReturnValue(makeDocument(2, ['', 'ii']))

		expect(await openLabels('/partly-labelled.pdf', 2)).toEqual(['Page 1', 'Page ii'])
	})
})

/*
 * The hook fetches the document with `fetch(src)`: CORS mode, with credentials only on the same
 * origin. A preload matches that request only with `crossorigin="anonymous"`. Without it, the
 * browser fetches the document twice.
 */
describe('usePdfViewerDocument · preload', () => {
	it('preloads a cold src in the server render', () => {
		function Viewer() {
			usePdfViewerDocument('/cold.pdf')

			return null
		}

		const html = renderToString(createElement(Viewer))

		expect(html).toContain('rel="preload"')

		expect(html).toContain('href="/cold.pdf"')

		expect(html).toContain('as="fetch"')

		// React writes `anonymous` as the empty value, which the HTML standard reads as `anonymous`.
		expect(html).toContain('crossorigin=""')
	})

	// React preloads an href once for each document, so this src is used by no other case.
	it('preloads a cold src on its first client render', () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise<Response>(() => {})),
		)

		renderHook(() => usePdfViewerDocument('/first-render.pdf'))

		const link = document.head.querySelector('link[rel="preload"][href="/first-render.pdf"]')

		expect(link).toHaveAttribute('as', 'fetch')

		expect(link).toHaveAttribute('crossorigin', '')
	})

	it('does not preload a resident document', async ({ signal }) => {
		ensureDocumentLoad('/resident.pdf', () => Promise.resolve())

		await tick()

		signal.throwIfAborted()

		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise<Response>(() => {})),
		)

		renderHook(() => usePdfViewerDocument('/resident.pdf'))

		expect(document.head.querySelector('link[href="/resident.pdf"]')).toBeNull()
	})
})

describe('usePdfViewerDocument · base raster', () => {
	/*
	 * An A0 page is 2384 by 3370 points. At the base scale of a 2x screen its canvas is 32 MiP,
	 * which is more than Safari on iOS permits (16 MiP). Safari then draws nothing.
	 */
	it('keeps the canvas of an A0 page at a 2x screen under the iOS canvas limit', async () => {
		const a0 = { width: 2384, height: 3370 }

		const page = {
			getViewport: ({ scale }: { scale: number }) => ({
				width: a0.width * scale,
				height: a0.height * scale,
			}),
			render: () => ({ promise: Promise.resolve(), cancel: () => {} }),
			cleanup: () => {},
		}

		getDocumentMock.mockReturnValue({
			promise: Promise.resolve({
				numPages: 1,
				getPage: async () => page,
				getPageLabels: async () => null,
			}),
			destroy: () => Promise.resolve(),
		})

		vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(2)

		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(new ArrayBuffer(8))),
		)

		const canvases: HTMLCanvasElement[] = []

		const create = document.createElement.bind(document)

		vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
			const element = create(tag)

			if (tag === 'canvas') canvases.push(element as HTMLCanvasElement)

			return element
		}) as typeof document.createElement)

		renderHook(() => {
			usePdfViewerDocument('/a0.pdf')

			const focus = usePdfViewerDocumentFocus('/a0.pdf', 1)

			// The frame of the page gives its width from a `ResizeObserver`, which jsdom does not run.
			useEffect(() => focus?.sizeRaster(0, 600), [focus])
		})

		await waitFor(() => expect(canvases.length).toBeGreaterThan(0))

		// jsdom has no 2D context, so the render stops after it sizes the canvas. That size is
		// what a browser allocates.
		const [canvas] = canvases

		expect((canvas?.width ?? 0) * (canvas?.height ?? 0)).toBeLessThanOrEqual(4096 * 4096)
	})
})

/*
 * pdf.js destroys a worker only when the load created it. When a load owns the worker of a port,
 * its release marks that worker pending-destroy. A load that starts before the release completes
 * then throws. So the viewer gives each load the worker of the port.
 */
describe('usePdfViewerDocument · worker port', () => {
	it('hands each load the worker of a workerPort that the caller set', async ({ signal }) => {
		const port = {}

		globalWorkerOptions.workerPort = port

		getDocumentMock.mockImplementation(() => makeDocument(1, null))

		await openLabels('/first.pdf', 1)

		signal.throwIfAborted()

		resetDocumentCache()

		await openLabels('/second.pdf', 1)

		const workers = getDocumentMock.mock.calls.map(([options]) => options.worker)

		expect(workers).toHaveLength(2)

		expect(workers[0]).toEqual({ port })

		expect(workers[1]).toBe(workers[0])
	})
})

/*
 * The worker script is the largest file of an open. The first open starts the worker before
 * pdf.js loads, so the two files download at the same time. A caller that set the worker of
 * pdf.js keeps it, and the worker that the open started ends.
 *
 * Each case imports the hook again, because the worker of the viewer is module state.
 */
describe('usePdfViewerDocument · first worker', () => {
	/** A `Worker` stand-in, with the workers that each case constructs. */
	function stubWorker() {
		const started: (EventTarget & { terminated: boolean })[] = []

		vi.stubGlobal(
			'Worker',
			class extends EventTarget {
				terminated = false

				constructor() {
					super()

					started.push(this)
				}

				terminate() {
					this.terminated = true
				}
			},
		)

		return started
	}

	/** Imports a fresh copy of the hook and of its cache. */
	async function importFresh() {
		vi.resetModules()

		const { usePdfViewerDocument: useFresh } = await import(
			'../../components/pdf-viewer/use-pdf-viewer-document'
		)

		const { resetDocumentCache: resetFresh } = await import(
			'../../components/pdf-viewer/pdf-viewer-document-cache'
		)

		return { useFresh, resetFresh }
	}

	/** Opens `src` on a fresh copy of the hook, and gives the worker of each `getDocument`. */
	async function openFresh(src: string, onFetch: () => void) {
		const { useFresh, resetFresh } = await importFresh()

		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				onFetch()

				return new Response(new Uint8Array([37, 80, 68, 70]))
			}),
		)

		getDocumentMock.mockImplementation(() => makeDocument(1, null))

		const { result, unmount } = renderHook(() => useFresh(src))

		await waitFor(() => expect(result.current.pages).toHaveLength(1))

		unmount()

		resetFresh()

		return getDocumentMock.mock.calls.map(([options]) => options.worker)
	}

	it('starts the worker before the fetch of the first open, and hands it to pdf.js', async () => {
		globalWorkerOptions.workerSrc = ''

		const started = stubWorker()

		let startedAtFetch = -1

		const [worker] = await openFresh('/first.pdf', () => {
			startedAtFetch = started.length
		})

		expect(startedAtFetch).toBe(1)

		expect(worker).toEqual({ port: started[0] })

		expect(started[0]?.terminated).toBe(false)
	})

	/*
	 * A worker URL on another origin makes `new Worker` throw. A caller with such assets sets
	 * `workerSrc`, so the throw of the early start must not fail the open.
	 */
	it('opens where the early start throws and the caller set workerSrc', async () => {
		vi.stubGlobal(
			'Worker',
			class {
				constructor() {
					throw new DOMException('Cross-origin worker', 'SecurityError')
				}
			},
		)

		const [worker] = await openFresh('/first.pdf', () => {})

		expect(worker).toBeUndefined()
	})

	it('ends the started worker where the caller set workerSrc', async () => {
		const started = stubWorker()

		const [worker] = await openFresh('/first.pdf', () => {})

		expect(worker).toBeUndefined()

		expect(started).toHaveLength(1)

		expect(started[0]?.terminated).toBe(true)
	})

	/*
	 * A script that does not load gives an `error` event on the worker. pdf.js does not listen
	 * for it on a port that it receives, so its load never settles.
	 */
	it('fails the load when the worker fails, and starts a new worker on the retry', async ({
		signal,
	}) => {
		globalWorkerOptions.workerSrc = ''

		const started = stubWorker()

		const { useFresh, resetFresh } = await importFresh()

		onTestFinished(resetFresh)

		signal.throwIfAborted()

		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(new Uint8Array([37, 80, 68, 70]))),
		)

		getDocumentMock.mockReturnValueOnce({
			promise: new Promise(() => {}),
			destroy: () => Promise.resolve(),
		})

		const { result, rerender } = renderHook(({ src }) => useFresh(src), {
			initialProps: { src: '/first.pdf' },
		})

		await waitFor(() => expect(getDocumentMock).toHaveBeenCalledOnce())

		started[0]?.dispatchEvent(new Event('error'))

		await waitFor(() => expect(result.current.error).not.toBeNull())

		expect(result.current.loading).toBe(false)

		getDocumentMock.mockImplementation(() => makeDocument(1, null))

		act(() => result.current.retry())

		await waitFor(() => expect(result.current.pages).toHaveLength(1))

		expect(started).toHaveLength(2)

		expect(getDocumentMock.mock.lastCall?.[0].worker).toEqual({ port: started[1] })

		// A late error of the old worker does not touch the new one.
		started[0]?.dispatchEvent(new Event('error'))

		rerender({ src: '/second.pdf' })

		await waitFor(() => expect(getDocumentMock).toHaveBeenCalledTimes(3))

		expect(started).toHaveLength(2)
	})

	it('opens with another worker when the first one fails before pdf.js loads', async () => {
		globalWorkerOptions.workerSrc = ''

		const started = stubWorker()

		const [worker] = await openFresh('/first.pdf', () => {
			started[0]?.dispatchEvent(new Event('error'))
		})

		expect(started).toHaveLength(2)

		expect(worker).toEqual({ port: started[1] })
	})

	it('keeps the shared worker for the next open', async ({ signal }) => {
		globalWorkerOptions.workerSrc = ''

		const started = stubWorker()

		const { useFresh, resetFresh } = await importFresh()

		onTestFinished(resetFresh)

		signal.throwIfAborted()

		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(new Uint8Array([37, 80, 68, 70]))),
		)

		getDocumentMock.mockImplementation(() => makeDocument(1, null))

		const { result, rerender } = renderHook(({ src }) => useFresh(src), {
			initialProps: { src: '/first.pdf' },
		})

		await waitFor(() => expect(result.current.pages).toHaveLength(1))

		// A caller that sets its own worker late does not end the worker of an open document.
		globalWorkerOptions.workerSrc = 'mock-worker'

		rerender({ src: '/second.pdf' })

		await waitFor(() => expect(getDocumentMock).toHaveBeenCalledTimes(2))

		expect(started).toHaveLength(1)

		expect(started[0]?.terminated).toBe(false)
	})
})

describe('usePdfViewerDocument · loading task', () => {
	// The shared worker keeps the bytes of the file until the loading task is destroyed.
	it('destroys the loading task of a document that pdf.js refuses', async () => {
		const destroy = vi.fn(() => Promise.resolve())

		getDocumentMock.mockReturnValue({
			promise: Promise.reject(new Error('No password given')),
			destroy,
		})

		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Uint8Array([37, 80]))))

		const { result } = renderHook(() => usePdfViewerDocument('/locked.pdf'))

		await waitFor(() => expect(result.current.error?.message).toBe('No password given'))

		expect(destroy).toHaveBeenCalledOnce()
	})

	it('keeps the loading task of an open document until the document leaves the cache', async ({
		signal,
	}) => {
		const destroy = vi.fn(() => Promise.resolve())

		getDocumentMock.mockReturnValue({ ...makeDocument(1, null), destroy })

		await openLabels('/open.pdf', 1)

		await tick()

		expect(destroy).not.toHaveBeenCalled()

		signal.throwIfAborted()

		resetDocumentCache()

		expect(destroy).toHaveBeenCalledOnce()
	})
})

describe('usePdfViewerDocumentFocus', () => {
	/** Serves `src` with five pages, and gives a renderer whose renders end only on a cancel. */
	function serveHeld(src: string) {
		const cancel = vi.fn()

		const render = vi.fn((_index: number) => {
			const job = deferred<null>()

			return {
				promise: job.promise,
				cancel: () => {
					cancel()

					job.reject(new Error('canceled'))
				},
			}
		})

		ensureDocumentLoad(src, async (report) => {
			report.open([1, 2, 3, 4, 5].map((id) => ({ id, src: '' })))

			report.serve(render)
		})

		return { render, cancel }
	}

	it('keeps the render of the page that the reader turns to', () => {
		const { render, cancel } = serveHeld('/turn.pdf')

		const { rerender } = renderHook(({ page }) => usePdfViewerDocumentFocus('/turn.pdf', page), {
			initialProps: { page: 1 },
		})

		rerender({ page: 2 })

		expect(cancel).not.toHaveBeenCalled()

		expect(render).toHaveBeenCalledExactlyOnceWith(0, 'full', 1)
	})

	it('cancels the render when the viewer leaves the document', () => {
		const { cancel } = serveHeld('/leave.pdf')

		const { unmount } = renderHook(() => usePdfViewerDocumentFocus('/leave.pdf', 1))

		unmount()

		expect(cancel).toHaveBeenCalledOnce()
	})
})
