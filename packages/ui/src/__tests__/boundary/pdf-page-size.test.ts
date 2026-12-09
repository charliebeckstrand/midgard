import { beforeEach, describe, expect, it, vi } from 'vitest'

// A server reads the size of the page that a PdfViewer shows first, so the
// first paint reserves the box of that page (CONVENTIONS §3.13). The suite
// mocks pdf.js and tests the seam of the function (CONVENTIONS §10.3).

/** The calls to the two pdf.js modules, in order. */
const calls: string[] = []

const getDocumentMock = vi.fn()

vi.mock('pdfjs-dist/legacy/build/pdf.worker.mjs', () => {
	calls.push('worker')

	return {}
})

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
	VerbosityLevel: { ERRORS: 0 },
	getDocument: (...args: unknown[]) => {
		calls.push('getDocument')

		return getDocumentMock(...args)
	},
}))

import { readPdfPageSize } from '../../server/pdf-page-size'

type Size = { width: number; height: number }

/** Makes a loading task whose document has the pages of the sizes that it gets. */
function makeTask(sizes: Size[]) {
	const getPage = vi.fn(async (page: number) => {
		const size = sizes[page - 1]

		if (!size) throw new Error('Invalid page request.')

		return {
			getViewport: ({ scale }: { scale: number }) => ({
				width: size.width * scale,
				height: size.height * scale,
			}),
		}
	})

	return {
		promise: Promise.resolve({ getPage }),
		destroy: vi.fn(async () => {}),
		getPage,
	}
}

const A4 = { width: 595, height: 842 }

const LETTER = { width: 612, height: 792 }

beforeEach(() => {
	getDocumentMock.mockReset()
})

describe('readPdfPageSize', () => {
	it('loads the worker module before it opens the document', async () => {
		getDocumentMock.mockReturnValue(makeTask([A4]))

		await readPdfPageSize(new Uint8Array([1]))

		expect(calls.indexOf('worker')).toBeGreaterThanOrEqual(0)

		expect(calls.indexOf('worker')).toBeLessThan(calls.indexOf('getDocument'))
	})

	it('gives the size of the first page at a scale of 1', async () => {
		const task = makeTask([A4, LETTER])

		getDocumentMock.mockReturnValue(task)

		expect(await readPdfPageSize(new Uint8Array([1]))).toEqual(A4)

		expect(task.getPage).toHaveBeenCalledWith(1)
	})

	it('reads the page that the caller gives', async () => {
		getDocumentMock.mockReturnValue(makeTask([A4, LETTER]))

		expect(await readPdfPageSize(new Uint8Array([1]), { page: 2 })).toEqual(LETTER)
	})

	it('gives pdf.js a copy of a Uint8Array', async () => {
		getDocumentMock.mockReturnValue(makeTask([A4]))

		const data = new Uint8Array([1, 2, 3])

		await readPdfPageSize(data)

		const [{ data: given }] = getDocumentMock.mock.calls[0] as [{ data: Uint8Array }]

		expect(given).toEqual(data)

		expect(given.buffer).not.toBe(data.buffer)
	})

	it('gives pdf.js a copy of an ArrayBuffer', async () => {
		getDocumentMock.mockReturnValue(makeTask([A4]))

		const { buffer } = new Uint8Array([1, 2, 3])

		await readPdfPageSize(buffer)

		const [{ data: given }] = getDocumentMock.mock.calls[0] as [{ data: Uint8Array }]

		expect([...given]).toEqual([1, 2, 3])

		expect(given.buffer).not.toBe(buffer)
	})

	it('gives null and destroys the task for a page that the file does not have', async () => {
		const task = makeTask([A4])

		getDocumentMock.mockReturnValue(task)

		expect(await readPdfPageSize(new Uint8Array([1]), { page: 2 })).toBeNull()

		expect(task.destroy).toHaveBeenCalledOnce()
	})

	it('gives null for a file that does not open', async () => {
		// The task rejects when pdf.js makes it, so no rejection waits with no handler.
		getDocumentMock.mockImplementation(() => ({
			promise: Promise.reject(new Error('Invalid PDF structure.')),
			destroy: vi.fn(async () => {}),
		}))

		expect(await readPdfPageSize(new Uint8Array([1]))).toBeNull()
	})

	it('gives null for a page with no area', async () => {
		getDocumentMock.mockReturnValue(makeTask([{ width: 0, height: 842 }]))

		expect(await readPdfPageSize(new Uint8Array([1]))).toBeNull()
	})
})
