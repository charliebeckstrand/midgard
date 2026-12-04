/**
 * What a reader waits for when a PDF opens cold, and where that time goes.
 *
 * - `cold open · N pages` mounts `PdfViewer` on a document that nothing holds, and each
 *   sample ends when the render queue is idle: the shown page, its neighbor, and the
 *   thumbnails that the rail shows. The first page is when the reader can read, and the settle is when the rail is
 *   whole. The sample times the settle. The last sample of each count prints the mean time to
 *   the first painted page, and the full rasters that the open rendered.
 * - `cold open · 1 page · zoom 2` opens one page at a zoom of 2. The page shows wider than its
 *   slot, so the queue renders it again at a larger scale after the first paint.
 * - `stage · …` splits one page into the steps that the rasterizer takes: the pdf.js render
 *   onto a canvas, then the encode that turns the canvas into the image the viewer shows.
 *   The encoders beside PNG are the alternatives, so each one's cost is on record. The
 *   group also prints the size of the page in each format. The `bitmap` row is the path that
 *   the viewer takes now: it keeps the canvas as an `ImageBitmap`, with no encode.
 *   The `work only` rows answer each animation frame that pdf.js waits for in a microtask, so
 *   they give the work of a render without its frame pacing.
 * - `flip · resident page` shows a page that has a full raster, from the commit to the page that
 *   can paint. The bench also prints the rasters that the document holds.
 * - `flip · far page` shows a page with no full raster, so each sample is one render.
 *
 * The documents come from `pdf-fixtures.ts`: US-Letter invoice pages with 40 rows of text,
 * built in memory. The file loads the legacy build of pdf.js, as the viewer does, because the
 * modern build calls built-ins that the browser floor in `.browserslistrc` lacks. Its worker goes in as the
 * global `workerPort`, so it lives for the whole run, as the viewer's shared worker does in an
 * app. The viewer gives each load the worker of that port, so the release of one sample does
 * not destroy the worker that the next sample opens on.
 *
 * `findings/pdf-viewer.md` holds the baseline and the optimization log. In the baseline, the first
 * page painted only when the whole document settled, because the viewport showed a page only while
 * `loading` was false. The viewport now shows a page as it lands, so the first paint no longer
 * grows with the page count. Each page after the first still adds to the settle.
 */

import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { page } from 'vitest/browser'
import { PdfViewer } from '../../components/pdf-viewer'
import {
	documentCacheState,
	getDocumentSnapshot,
	hasRaster,
	resetDocumentCache,
	subscribeDocument,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import { compareBenches } from '../compare'
import { host } from './harness'
import { makeInvoicePdf, servePdf } from './pdf-fixtures'

pdfjs.GlobalWorkerOptions.workerPort = new Worker(
	new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url),
	{ type: 'module' },
)

/** The page counts: one scan, a carrier invoice, the demo's paper, and a long packet. */
const PAGE_COUNTS = [1, 3, 14, 50] as const

/** Few samples, because one sample of the long packet takes seconds. */
const OPEN_OPTIONS = { time: 0, iterations: 5, warmupIterations: 1 } as const

/** The ms from mount to the first painted page of each sample, per page count. */
const firstPage = new Map<number, number[]>()

/** The full rasters that each sample rendered, per page count. */
const fullRasters = new Map<number, number[]>()

/** The thumbnails that the last sample rendered, per page count. */
const thumbnailRasters = new Map<number, number>()

/**
 * Mounts a viewer on a fresh copy of the document and resolves when it settles.
 *
 * @returns The ms from mount to the first page image that decoded in the viewport.
 */
async function openCold(
	bytes: Uint8Array,
	zoom = 1,
): Promise<{ painted: number; rasters: number; thumbnails: number; width: number }> {
	resetDocumentCache()

	const src = servePdf(bytes)

	// A sized box, as a panel gives it, so the viewport measures and shows the page.
	const box = host({ width: 800, height: 1000 })

	const root = createRoot(box)

	const start = performance.now()

	let painted = Number.NaN

	const observer = new MutationObserver(() => {
		if (!Number.isNaN(painted)) return

		const image = pageImage(box)

		if (!image) return

		painted = -1

		shown(image).then(() => {
			painted = performance.now() - start
		})
	})

	observer.observe(box, { childList: true, subtree: true })

	await new Promise<void>((resolve, reject) => {
		flushSync(() =>
			root.render(
				<PdfViewer
					src={src}
					fit="page"
					defaultZoom={zoom}
					aria-label="Invoice"
					onLoad={() => resolve()}
					onError={reject}
				/>,
			),
		)
	})

	// `onLoad` reports the open. The sample ends when the queue has nothing more to render.
	await rendered(src)

	const entry = documentCacheState().find((held) => held.src === src)

	const rasters = entry?.rasters ?? 0

	const thumbnails = entry?.thumbnails ?? 0

	const width = getDocumentSnapshot(src).pages[0]?.bitmap?.width ?? 0

	// The decode of the first page can land after the load report.
	while (painted < 0 || Number.isNaN(painted)) {
		await new Promise(requestAnimationFrame)
	}

	observer.disconnect()

	root.unmount()

	box.remove()

	URL.revokeObjectURL(src)

	return { painted, rasters, thumbnails, width }
}

/** The page image of the viewport: an `<img>`, or the `<canvas>` of a bitmap. */
function pageImage(box: HTMLElement) {
	return box.querySelector<HTMLImageElement | HTMLCanvasElement>(
		'[data-slot="pdf-viewer-page-frame"] [data-slot="pdf-viewer-page-image"]',
	)
}

/**
 * Resolves when `image` can paint: an `<img>` once it decodes, and a `<canvas>` at once,
 * because the viewer draws its bitmap in the commit that mounts it.
 */
function shown(image: HTMLImageElement | HTMLCanvasElement) {
	if (image instanceof HTMLCanvasElement) return Promise.resolve()

	return image.decode().catch(() => {})
}

/** Resolves when `src` is open and its queue has nothing more to render. */
function rendered(src: string) {
	return new Promise<void>((resolve) => {
		const done = () =>
			!getDocumentSnapshot(src).loading &&
			documentCacheState().find((entry) => entry.src === src)?.rendering === false

		if (done()) return resolve()

		const unsubscribe = subscribeDocument(src, () => {
			if (!done()) return

			unsubscribe()

			resolve()
		})
	})
}

/**
 * Runs `body` with a `requestAnimationFrame` that calls back in a microtask.
 *
 * @remarks pdf.js paints a display render in slices of 15 ms, and it waits for an animation
 * frame before each slice. A frame costs about 17 ms at 60 Hz, so a timed
 * render reads the frames and not the work. The render here still runs every slice, and the
 * difference from the frame-paced row is the wait.
 */
async function withoutFrames(body: () => Promise<void>) {
	const request = window.requestAnimationFrame

	let id = 0

	window.requestAnimationFrame = (callback) => {
		id += 1

		queueMicrotask(() => callback(performance.now()))

		return id
	}

	try {
		await body()
	} finally {
		window.requestAnimationFrame = request
	}
}

/** Runs `body` and counts the animation frames that it asks for. */
async function countFrames(body: () => Promise<void>): Promise<number> {
	const request = window.requestAnimationFrame

	let frames = 0

	window.requestAnimationFrame = (callback) => {
		frames += 1

		return request(callback)
	}

	try {
		await body()
	} finally {
		window.requestAnimationFrame = request
	}

	return frames
}

compareBenches(
	'pdf viewer · cold open',
	(bench) => {
		for (const count of PAGE_COUNTS) {
			const bytes = makeInvoicePdf(count)

			firstPage.set(count, [])

			fullRasters.set(count, [])

			bench(`cold open · ${count} pages · settled`, async () => {
				const samples = firstPage.get(count) ?? []

				const { painted, rasters, thumbnails } = await openCold(bytes)

				samples.push(painted)

				fullRasters.get(count)?.push(rasters)

				thumbnailRasters.set(count, thumbnails)

				// The bench prints only its own timing, so the last sample prints this one. The
				// warm-up sample is left out of the mean.
				if (samples.length === OPEN_OPTIONS.warmupIterations + OPEN_OPTIONS.iterations) {
					const timed = samples.slice(OPEN_OPTIONS.warmupIterations)

					const mean = timed.reduce((sum, value) => sum + value, 0) / timed.length

					console.log(
						`cold open · ${count} pages · first page painted · mean ${mean.toFixed(1)} ms · full rasters ${fullRasters.get(count)?.at(-1) ?? 0} · thumbnails ${thumbnailRasters.get(count) ?? 0}`,
					)
				}
			})
		}
	},
	OPEN_OPTIONS,
)

compareBenches(
	'pdf viewer · cold open · desktop rail',
	(bench) => {
		const bytes = makeInvoicePdf(50)

		let last: Awaited<ReturnType<typeof openCold>> | undefined

		let samples = 0

		// The default window of the suite is a phone, where the rail is a closed sheet and renders
		// no thumbnail. At a desktop width the rail is open beside the page, and the queue renders
		// the thumbnails in or near its view.
		bench('cold open · 50 pages · desktop rail · settled', async () => {
			await page.viewport(1280, 900)

			try {
				last = await openCold(bytes)
			} finally {
				await page.viewport(414, 896)
			}

			samples += 1

			if (samples === OPEN_OPTIONS.warmupIterations + OPEN_OPTIONS.iterations) {
				console.log(
					`cold open · 50 pages · desktop rail · first page painted ${last.painted.toFixed(1)} ms · full rasters ${last.rasters} · thumbnails ${last.thumbnails}`,
				)
			}
		})
	},
	OPEN_OPTIONS,
)

compareBenches(
	'pdf viewer · cold open · zoom 2',
	(bench) => {
		const bytes = makeInvoicePdf(1)

		const painted: number[] = []

		// The page shows at twice the size that fits the box, so it shows wider than its slot. The
		// queue paints the slot first, then renders the page again at the width that it shows.
		bench('cold open · 1 page · zoom 2 · settled', async () => {
			const last = await openCold(bytes, 2)

			painted.push(last.painted)

			if (painted.length === OPEN_OPTIONS.warmupIterations + OPEN_OPTIONS.iterations) {
				const timed = painted.slice(OPEN_OPTIONS.warmupIterations)

				const mean = timed.reduce((sum, value) => sum + value, 0) / timed.length

				console.log(
					`cold open · 1 page · zoom 2 · first page painted · mean ${mean.toFixed(1)} ms · full rasters ${last.rasters} · page raster ${last.width} px wide`,
				)
			}
		})
	},
	OPEN_OPTIONS,
)

compareBenches(
	'pdf viewer · stage · one invoice page at 2x',
	async (bench) => {
		const pdf = await pdfjs.getDocument({ data: makeInvoicePdf(1) }).promise

		const page = await pdf.getPage(1)

		const viewport = page.getViewport({ scale: 2 })

		const canvas = document.createElement('canvas')

		canvas.width = viewport.width
		canvas.height = viewport.height

		const context = canvas.getContext('2d')

		if (!context) throw new Error('No 2D context')

		const render = () => page.render({ canvas, canvasContext: context, viewport }).promise

		const thumbnailViewport = page.getViewport({ scale: 0.2 })

		const thumbnailCanvas = document.createElement('canvas')

		thumbnailCanvas.width = thumbnailViewport.width
		thumbnailCanvas.height = thumbnailViewport.height

		const thumbnailContext = thumbnailCanvas.getContext('2d')

		if (!thumbnailContext) throw new Error('No 2D context')

		const renderThumbnail = () =>
			page.render({
				canvas: thumbnailCanvas,
				canvasContext: thumbnailContext,
				viewport: thumbnailViewport,
			}).promise

		console.log(
			`render at 2x waits for ${(await countFrames(render)).toString()} frames, at 0.2x for ${(await countFrames(renderThumbnail)).toString()}`,
		)

		await render()

		const encode = (type: string, quality?: number) =>
			new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

		const sizes: string[] = []

		for (const [type, quality] of [
			['image/png', undefined],
			['image/webp', 0.92],
			['image/jpeg', 0.92],
		] as const) {
			const blob = await encode(type, quality)

			sizes.push(`${type} ${((blob?.size ?? 0) / 1024).toFixed(0)} KiB`)
		}

		console.log(
			`encoded page (${canvas.width}x${canvas.height}, raw ${((canvas.width * canvas.height * 4) / 1024 / 1024).toFixed(1)} MiB): ${sizes.join(', ')}`,
		)

		bench('stage · render to canvas', render)

		bench('stage · render to canvas · work only', () => withoutFrames(render))

		bench('stage · render at 0.2x · work only', () => withoutFrames(renderThumbnail))

		bench('stage · encode · png', () => encode('image/png').then(() => {}))

		bench('stage · bitmap · createImageBitmap', () =>
			createImageBitmap(canvas).then((bitmap) => bitmap.close()),
		)

		bench('stage · encode · webp 0.92', () => encode('image/webp', 0.92).then(() => {}))

		bench('stage · encode · jpeg 0.92', () => encode('image/jpeg', 0.92).then(() => {}))
	},
	{ time: 2_000 },
)

/**
 * Mounts a viewer on a document of `count` pages, and resolves when its queue is idle.
 *
 * @remarks Called from the first sample of a flip bench, not from the body of its group.
 * The body of a group runs before the benches of the group. A bench that resets the cache in
 * its samples would then take the document away before the flips run.
 *
 * Each flip bench has a group of its own for the same reason. Tinybench warms up each bench
 * of a group before it runs one. The mount of the second bench would then reset the cache
 * under the first, and the flips of the first would wait for a raster that never comes.
 */
async function mountResident(count: number) {
	resetDocumentCache()

	const src = servePdf(makeInvoicePdf(count))

	const box = host({ width: 800, height: 1000 })

	const root = createRoot(box)

	const view = (page: number, onLoad?: () => void) => (
		<PdfViewer src={src} page={page} fit="page" aria-label="Invoice" onLoad={onLoad} />
	)

	await new Promise<void>((resolve) => {
		flushSync(() => root.render(view(1, resolve)))
	})

	await rendered(src)

	/** Shows `page`, and resolves when its image has decoded. */
	const show = async (page: number) => {
		flushSync(() => root.render(view(page)))

		await waitForRaster(src, page - 1)

		const image = pageImage(box)

		if (image) await shown(image)
	}

	return { src, show }
}

compareBenches(
	'pdf viewer · page flip · resident',
	(bench) => {
		let resident: ReturnType<typeof mountResident> | undefined

		let current = 1

		// One flip, from the commit to the decoded image of the next page. The pages alternate, so
		// no sample reads an image that it already shows. Both are resident: the queue renders the
		// shown page and its neighbors.
		bench('flip · resident page', async () => {
			if (!resident) {
				resident = mountResident(14)

				await printResident((await resident).src)
			}

			const { show } = await resident

			current = current === 1 ? 2 : 1

			await show(current)
		})
	},
	{ time: 2_000 },
)

compareBenches(
	'pdf viewer · page flip · far',
	(bench) => {
		let packet: ReturnType<typeof mountResident> | undefined

		let step = 0

		/*
		 * A flip to a page that holds no raster: one render, from the commit to the decoded image.
		 * The cycle moves 5 pages at a time over 50 pages, so each page comes back after 10 moves.
		 * Each move leaves at least one raster, so the bound of 8 has dropped the page by then.
		 */
		bench('flip · far page', async () => {
			packet ??= mountResident(50)

			const { show } = await packet

			step = (step + 1) % 10

			await show(step * 5 + 1)
		})
	},
	{ time: 2_000 },
)

/** Prints the rasters that a resident document holds. */
async function printResident(src: string) {
	const { pages } = getDocumentSnapshot(src)

	const full = pages.filter(hasRaster)

	let bytes = 0

	for (const page of pages) {
		if (page.thumbnail) bytes += (await (await fetch(page.thumbnail)).blob()).size
	}

	const entry = documentCacheState().find((held) => held.src === src)

	console.log(
		`resident · ${pages.length} pages · ${full.length} full rasters as ${((entry?.bitmapBytes ?? 0) / 1024 / 1024).toFixed(1)} MiB of bitmap · ${(bytes / 1024 / 1024).toFixed(2)} MiB of thumbnail PNG`,
	)
}

/** Resolves when the page at the 0-based `index` of `src` has its full raster. */
function waitForRaster(src: string, index: number) {
	return new Promise<void>((resolve) => {
		const done = () => hasRaster(getDocumentSnapshot(src).pages[index])

		if (done()) return resolve()

		const unsubscribe = subscribeDocument(src, () => {
			if (!done()) return

			unsubscribe()

			resolve()
		})
	})
}
