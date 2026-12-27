'use client'

import type {
	PDFDocumentLoadingTask,
	PDFDocumentProxy,
	PDFPageProxy,
	PageViewport,
} from 'pdfjs-dist'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { preload } from 'react-dom'
import { clamp } from '../../utilities/clamp'
import { noop } from '../../utilities/noop'
import { PdfBinaryData } from './pdf-viewer-binary-data'
import type {
	PdfDocumentSnapshot,
	PdfLoadReport,
	PdfPageRaster,
	PdfRenderJob,
} from './pdf-viewer-document-cache'
import {
	EMPTY_DOCUMENT_SNAPSHOT,
	MAX_RASTER_PIXELS,
	ensureDocumentLoad,
	focusPage,
	getDocumentSnapshot,
	removeFocus,
	showPages,
	showThumbnails,
	sizePage,
	subscribeDocument,
} from './pdf-viewer-document-cache'
import { PdfFetchError } from './pdf-viewer-load-error'
import { PDF_VIEWER_THUMBNAIL_WIDTH } from './pdf-viewer-rail'
import type { TextRun } from './pdf-viewer-text-tiles'
import { tileRuns } from './pdf-viewer-text-tiles'
import type { PdfViewerSlot } from './types'
import { lineGap } from './use-pdf-viewer-document-pages'

/**
 * Loads pdf.js from its legacy build.
 *
 * @remarks The modern build calls new built-ins with no fallback: `Promise.try` on each message
 * to the worker, and `Map.prototype.getOrInsertComputed`, `Math.sumPrecise` and the
 * `Uint8Array` base64 methods. MDN's compatibility data puts its floor at Chrome 147, Firefox
 * 144 and Safari 26.2, far above the floor in `.browserslistrc`. The legacy build carries a
 * polyfill for each one. It makes this chunk and the worker larger, and both load only when a
 * PDF opens. Its polyfills go on the globals, and only where a
 * built-in is missing.
 *
 * @fallback promise-try until floor
 * @fallback getorinsert until floor
 * @fallback math-sum-precise until floor
 * @fallback uint8array-base64-hex until floor
 * @internal
 */
function loadPdfjs() {
	return import('pdfjs-dist/legacy/build/pdf.mjs')
}

/** A worker that the viewer started. @internal */
type StartedWorker = {
	port: Worker
	/** Rejects when the worker fails, such as a script that does not load. */
	failed: Promise<never>
}

/**
 * The one worker every load shares, or `null` before the first open and after a worker that failed.
 *
 * @remarks Held here, and handed to `getDocument` as `worker`. pdf.js destroys a worker only
 * when the load created it. On a port, `loadingTask.destroy()` marks the worker of the port
 * pending-destroy until its round trip to the worker completes. A `getDocument` on that port
 * in this window throws. Two loads reach this window when one document is released while
 * another still opens, which two viewers on different scans do. After the round trip, the
 * destroy tears down the worker that the other loads of the port use. pdf.js never destroys
 * a worker that the caller gives.
 *
 * The first open starts it before pdf.js loads. The worker script is the largest file that an
 * open loads. When it started only after pdf.js had loaded and run, the two downloads came one
 * after the other. On a phone with a slow CPU, that wait was about half a second of each first
 * open.
 * @internal
 */
let sharedWorker: StartedWorker | null = null

/** True once pdf.js has loaded, after which the options of the caller are known at once. @internal */
let pdfjsLoaded = false

/**
 * Starts the worker of pdf.js as the {@link sharedWorker}.
 *
 * @remarks A script that does not load gives an `error` event, not a throw. pdf.js listens for
 * that event only on a worker that it starts itself. On a port that it receives, a load posts to
 * the dead worker and never settles. So a worker that fails rejects the loads that wait on it,
 * and stops being the shared one. The next load then starts a new worker.
 *
 * `new Worker(new URL(…, import.meta.url))` rather than a bundler-specific import.
 * Both Vite and webpack recognize that exact form and emit the worker as an asset, which a
 * `?url` query does not. Webpack resolves an `import()` specifier statically whether or not
 * the call is reachable. A Vite-only query therefore breaks the build of any app that merely
 * renders this component.
 * @internal
 */
function startWorker(): StartedWorker {
	const port = new Worker(new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url), {
		type: 'module',
	})

	const failed = new Promise<never>((_, reject) => {
		port.addEventListener('error', () => {
			if (sharedWorker?.port === port) sharedWorker = null

			reject(new Error('The worker of pdf.js failed.'))
		})
	})

	// The worker can fail while no load waits on it.
	failed.catch(noop)

	sharedWorker = { port, failed }

	return sharedWorker
}

/**
 * Resolves the worker to hand `getDocument`, creating it on first use.
 *
 * @returns The worker, and the failure of a worker that the viewer started. No worker when this
 * environment cannot run one. In that case, `getDocument` is left to pdf.js's own resolution. In
 * practice that is Node and jsdom, where pdf.js pre-sets `workerSrc` itself; a browser always has
 * `Worker`.
 * @remarks The first open starts the worker before pdf.js loads ({@link sharedWorker}), so the
 * two files download at the same time.
 *
 * A caller that has set `workerPort` or `workerSrc` itself keeps that choice. Only the options
 * of pdf.js tell, so the first open of such a caller ends the worker that it started, and no
 * later open starts one. A `workerPort` goes to `getDocument` as the worker of that port, for
 * the reason at {@link sharedWorker}. `PDFWorker.create` gives the worker that pdf.js keeps for
 * the port. A `workerSrc` gives each load a worker of its own, which shares nothing, so this
 * returns no worker.
 * @internal
 */
async function resolveWorker(): Promise<{
	worker?: import('pdfjs-dist').PDFWorker
	failed?: Promise<never>
}> {
	// The repo's spelling for an absent global, and narrower than a try/catch, which would
	// also swallow a CSP `worker-src` refusal and silently downgrade every consumer to
	// main-thread rasterization.
	const canStart = typeof Worker !== 'undefined'

	if (!pdfjsLoaded && !sharedWorker && canStart) {
		// The early start can throw where the options of the caller would have stopped it, such
		// as a worker URL on another origin. The start is then left to the code below, which
		// reads the options first, as it did before the early start.
		try {
			startWorker()
		} catch {}
	}

	const pdfjs = await loadPdfjs()

	// Only the early start is unused. A later open can find a worker that an open document uses.
	const early = pdfjsLoaded ? null : sharedWorker

	pdfjsLoaded = true

	const { workerPort, workerSrc } = pdfjs.GlobalWorkerOptions

	if (workerPort || workerSrc) {
		if (early) {
			early.port.terminate()

			sharedWorker = null
		}

		return workerPort ? { worker: pdfjs.PDFWorker.create({ port: workerPort }) } : {}
	}

	if (!canStart) return {}

	const { port, failed } = sharedWorker ?? startWorker()

	// `PDFWorker.create`, not `new PDFWorker`: the generated types declare the constructor's
	// `port` as `null | undefined` while the static's `PDFWorkerParameters.port` is correctly
	// `Worker | undefined`. Same object either way: `create` returns the instance cached
	// against this port.
	return { worker: pdfjs.PDFWorker.create({ port }), failed }
}

/** State returned by {@link usePdfViewerDocument}: the rasterized pages, a download/print URL, and load progress. @internal */
type PdfDocumentResult = PdfDocumentSnapshot & {
	/**
	 * True while a `src` has no load yet: the snapshot is still the frozen empty one.
	 *
	 * @remarks The load starts in an effect, so the first render of a cold `src` reads the empty
	 * snapshot. The server render reads it too. Without this flag, that render reads as a
	 * settled document with no pages. `loading` keeps its meaning: a run is in flight.
	 *
	 * Identity is the exact test. Every publish makes a new snapshot, so a settled load never
	 * matches, even one that rasterized no pages.
	 */
	pending: boolean
	/**
	 * Loads the `src` again after a load that failed before the document opened. A no-op with
	 * no `src`, while a load runs, and where the document opened.
	 */
	retry: () => void
}

/**
 * The device pixels that a render draws for each CSS pixel: the device pixel ratio, from `min`
 * up to 2.
 *
 * @internal
 */
function pixelDensity(min: number): number {
	return clamp(window.devicePixelRatio || 1, min, 2)
}

/**
 * Renders one parsed page onto a canvas of its own, and keeps the result.
 *
 * @returns A job that gives the raster, or `null` for a page with no 2D context or an encode
 * that fails. The rest of the document still renders. A full raster is an `ImageBitmap`, which
 * costs no encode. A thumbnail is a PNG blob URL: it is small, and the rail shows it in an
 * `<img>`.
 * @remarks A full raster holds no more than {@link MAX_RASTER_PIXELS}. A larger page renders
 * smaller than its slot, and the browser scales it up.
 *
 * The canvas lives for one render. Its backing store is freed when the render ends,
 * and the page frees its operator list. So a document keeps no canvas and no operator list
 * between renders, only the images that the cache holds.
 *
 * pdf.js waits for an animation frame before each slice of a display render, and it has no
 * option to skip the waits. The `print` intent skips them, but it changes the annotations
 * that draw, so the render keeps the display intent.
 * @internal
 */
function renderPage(page: PDFPageProxy, raster: PdfPageRaster, scale: number): PdfRenderJob {
	const points = page.getViewport({ scale: 1 })

	const density = pixelDensity(1)

	const viewport = page.getViewport({
		scale:
			raster === 'full'
				? Math.min(scale, Math.sqrt(MAX_RASTER_PIXELS / (points.width * points.height)))
				: Math.min(scale, (PDF_VIEWER_THUMBNAIL_WIDTH * density) / points.width),
	})

	const canvas = document.createElement('canvas')

	canvas.width = viewport.width
	canvas.height = viewport.height

	const context = canvas.getContext('2d')

	if (!context) return { promise: Promise.resolve(null), cancel: noop }

	const task = page.render({ canvas, canvasContext: context, viewport })

	const promise = (async () => {
		try {
			await task.promise

			if (raster === 'full') return await createImageBitmap(canvas)

			const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))

			return blob ? URL.createObjectURL(blob) : null
		} finally {
			canvas.width = 0
			canvas.height = 0

			page.cleanup()
		}
	})()

	return { promise, cancel: () => task.cancel() }
}

/**
 * Reads the size of each page of `doc` and publishes one slot for each, before any page renders.
 *
 * @returns The parsed pages, in order, for the render loop to reuse.
 * @remarks A parse, not a render, so it costs a small part of a page render (the PDF viewer bench).
 * Each slot carries the size of its page at `scale` and in points. The viewport, the page count and
 * the highlight geometry are therefore whole when the document opens.
 *
 * Each slot also carries the page label that the document prints, such as "iv" for a preface.
 * The cache holds one entry for each `src`, whatever the locale, so the slot keeps the printed
 * label alone, and the viewer adds the word "Page" in the language of the reader. A document with
 * no page labels, or a page whose label is empty, gets no printed label, and the viewer names it
 * by its number.
 * @internal
 */
async function openSlots(
	doc: PDFDocumentProxy,
	scale: number,
	report: PdfLoadReport,
): Promise<PDFPageProxy[]> {
	const parsed: PDFPageProxy[] = []

	const slots: PdfViewerSlot[] = []

	const labels = await doc.getPageLabels()

	for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
		const page = await doc.getPage(pageNumber)

		const viewport = page.getViewport({ scale })

		parsed.push(page)

		slots.push({
			id: pageNumber,
			src: '',
			...(labels?.[pageNumber - 1] ? { printedLabel: labels[pageNumber - 1] } : {}),
			width: viewport.width,
			height: viewport.height,
			pointWidth: viewport.width / scale,
			pointHeight: viewport.height / scale,
		})
	}

	report.open(slots)

	return parsed
}

/**
 * Joins the text items that pdf.js reads off a page into the text of the page.
 *
 * @remarks An item that ends a line takes a space after it, so the last word of a line does
 * not run into the first word of the next. Chinese and Japanese take none (see {@link lineGap}).
 * A marked-content item has no text, and adds nothing.
 * The whitespace collapses, because a screen reader speaks the text and does not show it.
 * @internal
 */
export function pageText(items: readonly object[]): string {
	let text = ''

	// True after a line end, until the next text tells what the line end puts there.
	let ended = false

	for (const item of items) {
		if (!('str' in item) || typeof item.str !== 'string') continue

		if (ended && item.str) {
			text += lineGap(text, item.str)

			ended = false
		}

		text += item.str

		if ('hasEOL' in item && item.hasEOL) ended = true
	}

	return text.replace(/\s+/g, ' ').trim()
}

/** The runs of a page and their fonts, as pdf.js reads them. */
type TextContent = Awaited<ReturnType<PDFPageProxy['getTextContent']>>

/**
 * How far the tiles of two runs overlap, in points. An engine rounds the height of a line to a
 * pixel, which would leave a seam between two tiles that only touch.
 */
const TILE_OVERLAP = 1

/** The font size that pdf.js gives a run, in the unit of the page. */
function fontHeight(run: HTMLElement): number {
	return Number.parseFloat(run.style.getPropertyValue('--font-height'))
}

/**
 * Pads each run over its share of the clear space of the page (see {@link tileRuns}). The
 * padding is in `em`, so a zoom changes nothing here. A negative margin and the origin of the
 * transform keep the text on its ink.
 *
 * A run of spaces has no ink. It takes no pointer, so a press on it goes to the text beside it.
 */
function padRuns(divs: HTMLElement[], content: TextContent, viewport: PageViewport) {
	const { pageWidth, pageHeight } = viewport.rawDims as { pageWidth: number; pageHeight: number }

	// pdf.js makes one run for each item that has a string, in the same order.
	const items = content.items.filter((item) => 'str' in item)

	const inked: { div: HTMLElement; run: TextRun }[] = []

	for (const [index, div] of divs.entries()) {
		const item = items[index]

		if (!item) break

		if (item.str.trim() === '') {
			div.style.pointerEvents = 'none'

			continue
		}

		const { left, top } = div.style

		const degrees = Number.parseFloat(div.style.getPropertyValue('--rotate')) || 0

		inked.push({
			div,
			run: {
				x: (Number.parseFloat(left) / 100) * pageWidth,
				y: (Number.parseFloat(top) / 100) * pageHeight,
				width: content.styles[item.fontName]?.vertical ? item.height : item.width,
				height: fontHeight(div),
				angle: (degrees * Math.PI) / 180,
			},
		})
	}

	const tiles = tileRuns(
		inked.map(({ run }) => run),
		pageWidth,
		pageHeight,
	)

	for (const [index, { div, run }] of inked.entries()) {
		const tile = tiles[index]

		if (!tile || run.height === 0) continue

		const across = run.height * (Number.parseFloat(div.style.getPropertyValue('--scale-x')) || 1)

		const [top, right, bottom, left] = [
			(tile.top + TILE_OVERLAP) / run.height,
			(tile.right + TILE_OVERLAP) / across,
			(tile.bottom + TILE_OVERLAP) / run.height,
			(tile.left + TILE_OVERLAP) / across,
		].map((size) => `${size.toFixed(3)}em`)

		div.style.padding = `${top} ${right} ${bottom} ${left}`

		div.style.margin = `-${top} 0 0 -${left}`

		div.style.transformOrigin = `${left} ${top}`
	}
}

/**
 * Draws the text of a page as one element of clear runs, through the text layer of pdf.js.
 *
 * @returns An element that fills the box of the page image. The layer that holds it styles the
 * runs (the `text` slot of the kata).
 * @remarks pdf.js gives the place of each run as a percentage of the page, and its font size in
 * pixels, in the unit of the page. The size is written again here as a plain number of points,
 * so the kata can multiply it by the size of a point in container units. A resize or a zoom
 * then draws nothing again.
 *
 * Each run has padding over the clear space around it (see {@link tileRuns}). The runs are on
 * their own in the page, so without the padding the browser finds no text near a point between
 * two runs. It takes the start or the end of the page in its place, and a selection jumps there.
 *
 * The places are those of the page before the rotation that the document gives it, and the page
 * image has that rotation. The element thus takes the box of the page before the rotation, and
 * turns it.
 * @internal
 */
async function drawPageText(page: PDFPageProxy, content: TextContent): Promise<HTMLElement> {
	const { TextLayer } = await loadPdfjs()

	const viewport = page.getViewport({ scale: 1 })

	const element = document.createElement('div')

	const layer = new TextLayer({ textContentSource: content, container: element, viewport })

	await layer.render()

	// pdf.js measures on a canvas that it leaves in the body.
	TextLayer.cleanup()

	padRuns(layer.textDivs, content, viewport)

	for (const run of layer.textDivs) {
		run.style.setProperty('--font-height', String(fontHeight(run) * viewport.userUnit))
	}

	// The width over the height of the turned page, for the box of a page on its side.
	const turned = viewport.rotation % 180 === 0 ? 1 : viewport.width / viewport.height

	Object.assign(element.style, {
		position: 'absolute',
		top: '50%',
		left: '50%',
		width: `${100 / turned}%`,
		height: `${100 * turned}%`,
		transform: `translate(-50%, -50%) rotate(${viewport.rotation}deg)`,
	})

	return element
}

/**
 * Fetches the PDF at `src`, publishes a slot for each page, and gives the cache the renderer of
 * its pages.
 *
 * @remarks Runs to the open or throws; it is not cancellable, because the cache owns its
 * lifetime rather than any one component (see {@link ensureDocumentLoad}). The pages render
 * after it, when the viewers ask for them (`focusPage`).
 *
 * A load that opens keeps its pdf.js document open, and hands the cache the release. The
 * document then lives as long as its cache entry, so a render needs no new parse. A load that
 * throws destroys its loading task itself, because a failed entry holds nothing to render. That
 * includes a document that pdf.js refuses: until the destroy, the worker keeps its bytes.
 * @internal
 */
async function rasterizeDocument(src: string, report: PdfLoadReport): Promise<void> {
	let owned: PDFDocumentLoadingTask | null = null

	try {
		// Independent: the worker chunk and the document itself. Serializing them costs a
		// round trip on the first open of a session.
		// A fetch that gets no response rejects. The viewer tells that apart from a response
		// with an error status.
		const [{ worker, failed }, response] = await Promise.all([
			resolveWorker(),
			fetch(src).catch((reason: unknown) => {
				throw new PdfFetchError(null, { cause: reason })
			}),
		])

		const pdfjs = await loadPdfjs()

		if (!response.ok) throw new PdfFetchError(response.status)

		const buffer = await response.arrayBuffer()

		report.documentUrl(URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' })))

		// The `Blob` above holds a copy of the bytes, so pdf.js can take this buffer.
		const task = pdfjs.getDocument({
			data: buffer,
			worker,
			BinaryDataFactory: PdfBinaryData,
		})

		owned = task

		// `failed` lives as long as the worker, and it holds the result of each race. So the
		// race gives no document.
		if (failed) await Promise.race([task.promise.then(noop), failed])

		const doc = await task.promise

		const scale = pixelDensity(1.5)

		const parsed = await openSlots(doc, scale, report)

		report.retain(() => task.destroy())

		// The entry owns the document from here, and the `finally` must not destroy it.
		owned = null

		report.read(async (index) => {
			const page = parsed[index]

			if (!page) throw new RangeError(`The document has no page at index ${index}`)

			const { items } = await page.getTextContent()

			// The cache keeps the text of each page that a search reads. The places of its runs are
			// many times larger, so the draw of a page reads them again.
			return {
				text: pageText(items),
				draw: async () => drawPageText(page, await page.getTextContent()),
			}
		})

		report.serve((index, raster, factor = 1) => {
			const page = parsed[index]

			if (!page) return { promise: Promise.resolve(null), cancel: noop }

			return renderPage(page, raster, scale * factor)
		})
	} finally {
		// Destroy through the loading task: pdf.js 6 removed `PDFDocumentProxy.destroy`,
		// which was an alias for this. It aborts the network requests and the worker.
		owned?.destroy()
	}
}

/**
 * Loads a PDF from `src`, and renders the pages that the viewers ask for to blob-URL images.
 *
 * @returns `{ pages, documentUrl, loading, error, pending, retry }`. `pages` has a slot for each page,
 * with its image once it renders. `documentUrl` is a same-origin blob URL of the source
 * document, for download and print. `loading` and `error` give the progress and the failure.
 * `pending` marks a `src` whose load has not started yet. `retry` loads the `src` again after a failure.
 * @remarks **The pages outlive this hook.** They live in a bounded module cache keyed on `src`
 * (`pdf-viewer-document-cache.ts`). A viewer that unmounts and comes back on the same
 * document re-reads the pages it already had, instead of re-fetching and re-rasterizing them.
 * That is what parking a panel by closing it does. `Overlay` gates its portal on `open`, so
 * the panel's children unmount. Before the cache, a reopen rebuilt the whole scan from its
 * skeleton.
 *
 * A `src` with no load yet is preloaded in the render, so the server render puts the download
 * in the head. A resident document is not preloaded again.
 *
 * Read through `useSyncExternalStore` rather than mirrored into state. A cache hit is
 * therefore visible *during the first render*, and paints no intervening skeleton frame.
 * Unmounting drops this viewer's subscription, which is also what makes the document
 * evictable; it does not cancel a
 * load or revoke anything.
 * @internal
 */
export function usePdfViewerDocument(src: string | undefined): PdfDocumentResult {
	const subscribe = useCallback((listener: () => void) => subscribeDocument(src, listener), [src])

	const snapshot = useCallback(() => getDocumentSnapshot(src), [src])

	// Nothing is rasterized on the server (there is no canvas to rasterize onto), so the
	// server snapshot is the empty one every miss returns.
	const serverSnapshot = useCallback(() => EMPTY_DOCUMENT_SNAPSHOT, [])

	const load = useCallback(() => {
		if (src) ensureDocumentLoad(src, (report) => rasterizeDocument(src, report))
	}, [src])

	useEffect(load, [load])

	const current = useSyncExternalStore(subscribe, snapshot, serverSnapshot)

	const pending = !!src && current === EMPTY_DOCUMENT_SNAPSHOT

	// A render, not the effect, starts the download. The server render puts the preload in the
	// head, so the document downloads while the page hydrates. `fetch(src)` is a CORS request,
	// and a preload matches it only with `crossOrigin: 'anonymous'`.
	if (pending) preload(src, { as: 'fetch', crossOrigin: 'anonymous' })

	return { ...current, pending, retry: load }
}

/** What {@link usePdfViewerDocumentFocus} returns, or `null` with no `src`. @internal */
export type PdfViewerDocumentFocus = {
	/** Names the thumbnails that the rail shows, as 0-based indices. */
	showThumbnails: (indices: number[]) => void
	/** Names the pages in or near the view of a continuous scroll, as 0-based indices. */
	showPages: (indices: number[]) => void
	/**
	 * Gives the width of the page at a 0-based index on screen, in CSS pixels. When the page shows
	 * wider than its raster, the queue renders it again at a larger scale, so its text stays sharp.
	 *
	 * @returns The function that withdraws the width.
	 */
	sizeRaster: (index: number, width: number) => () => void
}

/**
 * Asks the cache to render the page at the 1-based `page` of `src`, for as long as this viewer
 * shows it.
 *
 * @returns The functions that name the thumbnails the rail shows and give the width of the
 * page on screen, or `null` with no `src`.
 * @remarks The queue renders this page first, then a sharp copy if the width asks for one.
 * Its neighbors come next, and then the thumbnails that the rail shows. A page past the last page counts as
 * the last page, so a viewer can ask before the document opens.
 *
 * The width is not state. The frame of the page gives it from a `ResizeObserver`, so a resize
 * does not render the viewer again. A zoom changes the width and keeps the focus, so the
 * render in flight continues.
 * @internal
 */
export function usePdfViewerDocumentFocus(
	src: string | undefined,
	page: number,
): PdfViewerDocumentFocus | null {
	// One token for each mounted viewer, so two viewers on one document each keep a page.
	const [token] = useState(() => ({}))

	useEffect(() => focusPage(src, token, Math.max(page - 1, 0)), [src, token, page])

	// Not the cleanup of the effect above: a page turn would then cancel the render of the page
	// that the reader turns to.
	useEffect(() => () => removeFocus(src, token), [src, token])

	return useMemo(
		() =>
			src
				? {
						showThumbnails: (indices: number[]) => showThumbnails(src, token, indices),
						// The same density as a render.
						sizeRaster: (index: number, width: number) =>
							sizePage(src, token, index, width * pixelDensity(1)),
						showPages: (indices: number[]) => showPages(src, token, indices),
					}
				: null,
		[src, token],
	)
}
