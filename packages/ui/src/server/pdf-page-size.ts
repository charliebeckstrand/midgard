/// <reference path="./pdfjs-worker.d.ts" />

import type { PdfViewerPageSize } from '../components/pdf-viewer/types'

/** Options of {@link readPdfPageSize}. */
type PdfPageSizeOptions = {
	/**
	 * The page to read (1-based). Give the page that the `PdfViewer` shows first: its `page`
	 * or its `defaultPage`.
	 * @defaultValue 1
	 */
	page?: number
}

/**
 * Reads the size of a page of a PDF on the server, in points (1/72 in). Give the result to
 * the `pageSize` of a `PdfViewer`. Its first paint then reserves the box of the page, and its
 * height does not change when the document opens.
 *
 * The function reads the file with pdf.js, the engine of the viewer. Thus the size is the
 * size that the viewer shows: the crop box of the page, turned by its `/Rotate`.
 *
 * pdf.js takes the buffer that it reads, so the function copies `data`. The caller can use
 * its bytes again after the call.
 *
 * @remarks The first call loads pdf.js. A call does not decode the content of a page. Thus
 * its cost grows with the count of objects in the file, not with the size of its images.
 * The fetch of the file is not in this cost. A server that does not keep the file in memory
 * reads the size one time, for example when it stores the file. It then keeps the size with
 * the file.
 *
 * @param data - The bytes of the PDF file.
 * @returns The size of the page, or `null` when the file does not parse, has a password,
 * or has no such page.
 * @example
 * ```ts
 * const pageSize = await readPdfPageSize(await readFile(path))
 * ```
 */
export async function readPdfPageSize(
	data: Uint8Array | ArrayBuffer,
	{ page = 1 }: PdfPageSizeOptions = {},
): Promise<PdfViewerPageSize | null> {
	// The worker module sets `globalThis.pdfjsWorker`, which pdf.js reads before it imports a
	// worker file by a path relative to its own file. A server bundle moves that file, so the
	// path finds nothing there.
	const [{ getDocument, VerbosityLevel }] = await Promise.all([
		import('pdfjs-dist/legacy/build/pdf.mjs'),
		import('pdfjs-dist/legacy/build/pdf.worker.mjs'),
	])

	const task = getDocument({
		data: new Uint8Array(data instanceof ArrayBuffer ? data.slice(0) : data),
		verbosity: VerbosityLevel.ERRORS,
	})

	try {
		const document = await task.promise

		const { width, height } = (await document.getPage(page)).getViewport({ scale: 1 })

		return width > 0 && height > 0 ? { width, height } : null
	} catch {
		return null
	} finally {
		await task.destroy()
	}
}
