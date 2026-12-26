import { describe, expect, it } from 'vitest'
import { FileUploadGrid } from '../../../components/file-upload'
import { getSlot, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * The remove button of a photo is 32 px, and a finger gets 44 px. The wide hit
 * area ends at the outer side of the button. Past it, the area makes a narrow
 * panel around the grid scroll sideways, and a drag of a photo then scrolls it.
 */
describe('FileUploadGrid remove button on a touch screen (real browser)', () => {
	it.each(['ltr', 'rtl'] as const)('grows its hit area toward the photo in %s text', (dir) => {
		const { container } = renderUI(
			<div dir={dir} style={{ width: 340 }}>
				<FileUploadGrid defaultValue={[{ key: 'a', url: 'data:,' }]} />
			</div>,
		)

		const remove = getSlot(container, 'file-upload-remove')

		const button = remove.getBoundingClientRect()

		const area = getSlot(remove, 'touch-target').getBoundingClientRect()

		expect([button.width, button.height]).toEqual([32, 32])

		expect([area.width, area.height]).toEqual([44, 44])

		if (dir === 'ltr') expect(area.right).toBeNear(button.right, HALF_PIXEL)
		else expect(area.left).toBeNear(button.left, HALF_PIXEL)
	})
})
