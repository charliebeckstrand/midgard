import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PdfViewerPage } from '../../components/pdf-viewer/types'
import { usePdfViewerPageSize } from '../../components/pdf-viewer/use-pdf-viewer-page-size'

function loadedImage(naturalWidth: number, naturalHeight: number): HTMLImageElement {
	const img = document.createElement('img')

	Object.defineProperty(img, 'naturalWidth', { configurable: true, value: naturalWidth })

	Object.defineProperty(img, 'naturalHeight', { configurable: true, value: naturalHeight })

	return img
}

const plain: PdfViewerPage = { id: 1, src: '/p.png' }

describe('usePdfViewerPageSize', () => {
	it('returns null before any natural size is captured and no caller dimensions exist', () => {
		const { result } = renderHook(() => usePdfViewerPageSize())

		expect(result.current.getPageSize(plain)).toBeNull()

		expect(result.current.getPageSize(undefined)).toBeNull()
	})

	it('prefers caller-supplied width and height from the page model', () => {
		const { result } = renderHook(() => usePdfViewerPageSize())

		act(() => result.current.measureImage(plain, loadedImage(150, 250)))

		expect(result.current.getPageSize({ ...plain, width: 200, height: 300 })).toEqual({
			width: 200,
			height: 300,
		})
	})

	it('keeps the natural size of each image, and gives none to another image', () => {
		const { result } = renderHook(() => usePdfViewerPageSize())

		act(() => result.current.measureImage(plain, loadedImage(150, 250)))

		const other = { id: 1, src: '/b.png' }

		expect(result.current.getPageSize(other)).toBeNull()

		act(() => result.current.measureImage(other, loadedImage(300, 400)))

		expect(result.current.getPageSize(other)).toEqual({ width: 300, height: 400 })

		expect(result.current.getPageSize(plain)).toEqual({ width: 150, height: 250 })
	})
})
