import { describe, expect, it } from 'vitest'
import type { PdfViewerPage } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import { getSlot, renderUI } from '../helpers'

const pages: PdfViewerPage[] = Array.from({ length: 12 }, (_, index) => ({
	id: String(index),
	src: '',
	label: `Page ${index + 1}`,
	width: 612,
	height: 792,
}))

/**
 * The resize handle lies on the end edge of the rail, and the scrollbar of the thumbnail list
 * lies on the end edge of the list. A classic scrollbar is about 15px wide. A handle over it
 * takes the press of the scrollbar and resizes the rail, and the list does not scroll. So the
 * rail keeps a gutter for the handle, and the handle covers no part of the list.
 */
describe.each(['ltr', 'rtl'] as const)('pdf viewer rail handle, %s (real browser)', (dir) => {
	it('keeps the handle off the thumbnail list and its scrollbar', () => {
		const { container } = renderUI(
			<div dir={dir} style={{ width: 400, height: 500 }}>
				<PdfViewer pages={pages} thumbnails="rail" fit="width" className="h-full" />
			</div>,
		)

		const list = getSlot(container, 'pdf-viewer-thumbnails').getBoundingClientRect()

		const handle = getSlot(container, 'pdf-viewer-rail-handle').getBoundingClientRect()

		expect(handle.width).toBeGreaterThan(0)

		if (dir === 'ltr') expect(handle.left).toBeGreaterThanOrEqual(list.right)
		else expect(handle.right).toBeLessThanOrEqual(list.left)
	})

	// The gutter of the handle is part of the space after a tile, not more space after it.
	it('gives a tile the same space on each side', () => {
		const { container } = renderUI(
			<div dir={dir} style={{ width: 400, height: 500 }}>
				<PdfViewer pages={pages} thumbnails="rail" fit="width" className="h-full" />
			</div>,
		)

		const rail = getSlot(container, 'pdf-viewer-sidebar')

		const list = getSlot(container, 'pdf-viewer-thumbnails')

		const box = rail.getBoundingClientRect()

		// The space that a classic scrollbar of the list takes. It is 0 for an overlay scrollbar.
		const scrollbar = list.offsetWidth - list.clientWidth

		// The rail has a border on its end edge only.
		const border = rail.offsetWidth - rail.clientWidth

		const tile = getSlot(container, 'pdf-viewer-thumbnail').getBoundingClientRect()

		const start = dir === 'ltr' ? tile.left - box.left : box.right - tile.right

		const end = (dir === 'ltr' ? box.right - tile.right : tile.left - box.left) - border - scrollbar

		expect(start).toBeCloseTo(16, 0)

		expect(end).toBeCloseTo(16, 0)
	})

	// A press 24px wide, over the full height of the rail: the gutter and 16px past the border.
	it('takes a press on the full height of the line, 16px past the border', () => {
		const { container } = renderUI(
			<div dir={dir} style={{ width: 400, height: 500 }}>
				<PdfViewer pages={pages} thumbnails="rail" fit="width" className="h-full" />
			</div>,
		)

		const handle = getSlot(container, 'pdf-viewer-rail-handle')

		const box = handle.getBoundingClientRect()

		expect(box.width).toBe(24)

		// The handle starts at the gutter, so the rail ends 9px past the start of the handle: the
		// 8px gutter and the 1px border.
		const rail = getSlot(container, 'pdf-viewer-sidebar').getBoundingClientRect()

		expect(dir === 'ltr' ? rail.right - box.left : box.right - rail.left).toBe(9)

		const outward = dir === 'ltr' ? box.right - 1 : box.left + 1

		const inward = dir === 'ltr' ? box.left + 1 : box.right - 1

		for (const y of [box.top + 2, box.top + box.height / 2, box.bottom - 2]) {
			expect(document.elementFromPoint(outward, y)).toBe(handle)

			expect(document.elementFromPoint(inward, y)).toBe(handle)
		}

		const past = dir === 'ltr' ? box.right + 2 : box.left - 2

		expect(document.elementFromPoint(past, box.top + box.height / 2)).not.toBe(handle)
	})
})
