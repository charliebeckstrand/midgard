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
 * Reads the size of a page of a PDF on the server, in points (1/72 in), so that the first
 * paint of a `PdfViewer` reserves the box of the page. Give the result to the `pageSize`
 * of the viewer. The height of the viewer then does not change when the document opens.
 *
 * The size is the size that the viewer shows: the crop box of the page, turned by the
 * `/Rotate` of the page. The function reads the file with pdf.js, the engine of the viewer,
 * so the two sizes are equal.
 *
 * The function copies `data`, because pdf.js takes the buffer that it reads. The caller
 * can use its bytes again after the call.
 *
 * @remarks The first call loads pdf.js. A call does not decode the content of a page, so its
 * cost grows with the count of objects in the file, and not with the size of its images. The cost of the fetch
 * of the file is not in this call. A server that does not have the file in memory reads the
 * size one time, for example when it stores the file, and keeps the size with the file.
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
	const { getDocument, VerbosityLevel } = await import('pdfjs-dist/legacy/build/pdf.mjs')

	const task = getDocument({
		data: new Uint8Array(data).slice(),
		isEvalSupported: false,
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
