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

describe('usePdfViewerPageSize', () => {
	it('returns null before any natural size is captured and no caller dimensions exist', () => {
		const { result } = renderHook(() => usePdfViewerPageSize({ src: '/p.png' } as PdfViewerPage))

		expect(result.current.pageSize).toBeNull()
	})

	it('prefers caller-supplied width and height from the page model', () => {
		const { result } = renderHook(() =>
			usePdfViewerPageSize({ src: '/p.png', width: 200, height: 300 }),
		)

		expect(result.current.pageSize).toEqual({ width: 200, height: 300 })
	})

	it('captures the natural size on image load when no caller dimensions exist', () => {
		const { result } = renderHook(() => usePdfViewerPageSize({ src: '/p.png' } as PdfViewerPage))

		act(() => {
			result.current.measureImage(loadedImage(150, 250))
		})

		expect(result.current.pageSize).toEqual({ width: 150, height: 250 })
	})

	it('drops the natural size when the page shows another image', () => {
		const { result, rerender } = renderHook(
			({ page }: { page: PdfViewerPage }) => usePdfViewerPageSize(page),
			{ initialProps: { page: { id: 1, src: '/a.png' } } },
		)

		act(() => {
			result.current.measureImage(loadedImage(100, 200))
		})

		expect(result.current.pageSize).toEqual({ width: 100, height: 200 })

		rerender({ page: { id: 1, src: '/b.png' } })

		expect(result.current.pageSize).toBeNull()

		act(() => {
			result.current.measureImage(loadedImage(300, 400))
		})

		expect(result.current.pageSize).toEqual({ width: 300, height: 400 })
	})
})
