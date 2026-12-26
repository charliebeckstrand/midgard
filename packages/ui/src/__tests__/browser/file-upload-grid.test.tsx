import { beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { FileUploadGrid } from '../../components/file-upload'
import { WCAG_NON_TEXT, contrastRatio } from '../../utilities/contrast'
import { act, allBySlot, getSlot, present, renderUI } from '../helpers'
import { drag } from './helpers/drag'
import { painted } from './helpers/painted'

/** A photo that loads with no request. */
const url =
	'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%228%22%20height=%228%22/%3E'

/** The order of the photos on the page, one string for each row. */
function rows() {
	const shown = new Map<number, string>()

	for (const tile of allBySlot(document.body, 'file-upload-tile')) {
		const { top } = tile.getBoundingClientRect()

		shown.set(top, `${shown.get(top) ?? ''}${tile.dataset.key}`)
	}

	return [...shown.values()]
}

function grip(key: string) {
	const tile = document.querySelector<HTMLElement>(`[data-key="${key}"]`)

	return getSlot(present(tile, `photo ${key}`), 'file-upload-grip')
}

function center(element: Element) {
	const { left, top, width, height } = element.getBoundingClientRect()

	return { x: left + width / 2, y: top + height / 2 }
}

/**
 * The rows and the pointer drag of a photo grid. jsdom has no layout, so the
 * columns that the browser gives and the drag over dnd-kit ride a real browser.
 */
describe('FileUploadGrid order (real browser)', () => {
	beforeEach(() => {
		renderUI(
			// Three columns of 96 px, with room for the gaps and none for a fourth.
			<div style={{ width: 340 }}>
				<FileUploadGrid defaultValue={['a', 'b', 'c', 'd', 'e'].map((key) => ({ key, url }))} />
			</div>,
		)
	})

	it('drags a photo by its grip to another row', async () => {
		expect(rows()).toEqual(['abc', 'de'])

		const from = center(grip('a'))

		const to = center(grip('e'))

		const path = Array.from({ length: 6 }, (_, index) => ({
			x: from.x + ((index + 1) * (to.x - from.x)) / 6,
			y: from.y + ((index + 1) * (to.y - from.y)) / 6,
		}))

		const held = await drag(grip('a'), from, path)

		await expect
			.poll(() => document.querySelector('[data-lifted]')?.getAttribute('data-key'))
			.toBe('a')

		await held.release()

		await expect.poll(rows).toEqual(['bcd', 'ea'])
	})

	it('moves a lifted photo by one row with the down arrow key', async () => {
		act(() => grip('b').focus())

		await userEvent.keyboard(' {ArrowDown} ')

		await expect.poll(rows).toEqual(['acd', 'eb'])
	})
})

describe('FileUploadGrid controls on a photo (real browser)', () => {
	it.each(['white', 'black'])(
		'shows each icon at 3:1 on a %s photo, also on hover',
		async (photo) => {
			const { container } = renderUI(
				<FileUploadGrid defaultValue={['a', 'b'].map((key) => ({ key, url }))} />,
			)

			for (const slot of ['file-upload-grip', 'file-upload-remove']) {
				const control = present(container.querySelector(`[data-slot="${slot}"]`), slot)

				const ratio = () => {
					const { color, backgroundColor } = getComputedStyle(control)

					return contrastRatio(painted(color), painted(photo, backgroundColor))
				}

				expect(ratio()).toBeGreaterThanOrEqual(WCAG_NON_TEXT)

				await userEvent.hover(control)

				expect(ratio()).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
			}
		},
	)
})
