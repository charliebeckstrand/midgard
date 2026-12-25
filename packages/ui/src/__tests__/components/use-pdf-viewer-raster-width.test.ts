import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { usePdfViewerRasterWidth } from '../../components/pdf-viewer/use-pdf-viewer-raster-width'
import { mockDomGeometry } from '../helpers'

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
