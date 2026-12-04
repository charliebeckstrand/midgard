import { act, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getDocumentMock = vi.fn()

// Shape only. `beforeEach` sets workerSrc, so the viewer starts no worker: jsdom has none.
const globalWorkerOptions = { workerSrc: '' }

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
	GlobalWorkerOptions: globalWorkerOptions,
	getDocument: (...args: unknown[]) => getDocumentMock(...args),
}))

import { PdfViewer } from '../../components/pdf-viewer'
import {
	ensureDocumentLoad,
	resetDocumentCache,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import { PdfFetchError } from '../../components/pdf-viewer/pdf-viewer-load-error'
import { renderUI, setupUser } from '../helpers'

/**
 * A pdf.js stand-in for a document of `numPages` pages. A page has a size and no `render`, so
 * the viewer opens the document and draws no raster.
 */
function makeDocument(numPages: number) {
	const page = {
		getViewport: ({ scale }: { scale: number }) => ({ width: 612 * scale, height: 792 * scale }),
	}

	const doc = {
		numPages,
		getPage: () => Promise.resolve(page),
		getPageLabels: () => Promise.resolve(null),
		loadingTask: { destroy: () => Promise.resolve() },
	}

	return { promise: Promise.resolve(doc) }
}

beforeEach(() => {
	getDocumentMock.mockReset()

	globalWorkerOptions.workerSrc = 'mock-worker'

	vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock')

	vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})

afterEach(() => {
	resetDocumentCache()
})

/*
 * The Try again button of the failure state has the focus when the retry opens the document.
 * The failure state then goes, with its button. The focus must not drop to the body (WCAG
 * 2.4.3). It goes to the page picker, which shows the page that the viewer opened.
 */
describe('PdfViewer · retry focus', () => {
	it('gives the focus to the page picker when a retry opens the document', async () => {
		ensureDocumentLoad('/flaky.pdf', () => Promise.reject(new PdfFetchError(503)))

		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(new Response(new Uint8Array([37, 80, 68, 70]))),
		)

		getDocumentMock.mockImplementation(() => makeDocument(3))

		renderUI(<PdfViewer src="/flaky.pdf" />)

		await act(async () => {})

		const user = setupUser()

		screen.getByRole('button', { name: 'Try again' }).focus()

		await user.keyboard('{Enter}')

		await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())

		await waitFor(() =>
			expect(screen.getByRole('combobox', { name: 'Current page' })).toHaveFocus(),
		)
	})
})
