import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { usePdfViewerRasterWidth } from '../../components/pdf-viewer/use-pdf-viewer-raster-width'
import { mockDomGeometry } from '../helpers'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

// The effects of a page turn ask for a neighbor, so the width must be there before them. The
// observer reports only after the layout.
it.each([
	{ transposed: false, width: 600 },
	{ transposed: true, width: 800 },
])(
	'gives the width of the page at the mount of its frame, turned: $transposed',
	({ transposed, width }) => {
		const withdraw = vi.fn()

		const sizeRaster = vi.fn(() => withdraw)

		const { result } = renderHook(() =>
			usePdfViewerRasterWidth({ sizeRaster, index: 2, transposed }),
		)

		const frame = mockDomGeometry(document.createElement('div'), {
			clientWidth: 600,
			clientHeight: 800,
		})

		const detach = result.current(frame)

		expect(sizeRaster).toHaveBeenCalledExactlyOnceWith(2, width)

		detach?.()

		expect(withdraw).toHaveBeenCalledOnce()
	},
)

it('withdraws the width of the last resize', () => {
	const observers = stubResizeObserver()

	const withdrawMount = vi.fn()

	const withdrawResize = vi.fn()

	const sizeRaster = vi.fn((_index: number, width: number) =>
		width === 300 ? withdrawResize : withdrawMount,
	)

	const { result } = renderHook(() =>
		usePdfViewerRasterWidth({ sizeRaster, index: 2, transposed: false }),
	)

	const detach = result.current(document.createElement('div'))

	const [observer] = observers

	observer?.callback(
		[{ contentRect: { width: 300, height: 400 } } as ResizeObserverEntry],
		{} as ResizeObserver,
	)

	expect(sizeRaster).toHaveBeenLastCalledWith(2, 300)

	detach?.()

	expect(withdrawResize).toHaveBeenCalledOnce()

	expect(withdrawMount).not.toHaveBeenCalled()
})

it('gives the width for the new page when the page changes', () => {
	const sizeRaster = vi.fn(() => vi.fn())

	const { result, rerender } = renderHook(
		(index: number) => usePdfViewerRasterWidth({ sizeRaster, index, transposed: false }),
		{ initialProps: 2 },
	)

	rerender(3)

	result.current(mockDomGeometry(document.createElement('div'), { clientWidth: 600 }))

	expect(sizeRaster).toHaveBeenCalledExactlyOnceWith(3, 600)
})
