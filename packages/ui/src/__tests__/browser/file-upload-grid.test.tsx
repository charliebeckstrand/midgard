import { beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { FileUploadPhoto } from '../../components/file-upload'
import { FileUploadGrid } from '../../components/file-upload'
import { act, allBySlot, fireEvent, getSlot, present, renderUI, waitFor } from '../helpers'
import { HALF_PIXEL } from '../helpers/geometry/tolerance'
import { swallowsClicks } from '../helpers/residue'
import { drag } from './helpers/drag'
import { makeFinger } from './helpers/finger'
import { pause } from './helpers/wall-clock'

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

/** The button of the photo with `key`, when its image has loaded. */
async function photo(key: string) {
	const tile = document.querySelector<HTMLElement>(`[data-key="${key}"]`)

	const button = getSlot<HTMLButtonElement>(present(tile, `photo ${key}`), 'lightbox-trigger')

	await expect.poll(() => button.disabled).toBe(false)

	return button
}

/** The key of the photo that a pointer holds. */
const held = () => document.querySelector('[data-lifted]')?.getAttribute('data-key')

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

	it('drags a photo to another row, and opens no viewer at the drop', async () => {
		expect(rows()).toEqual(['abc', 'de'])

		const from = await photo('a')

		const start = center(from)

		const end = center(await photo('e'))

		const path = Array.from({ length: 6 }, (_, index) => ({
			x: start.x + ((index + 1) * (end.x - start.x)) / 6,
			y: start.y + ((index + 1) * (end.y - start.y)) / 6,
		}))

		const press = await drag(from, start, path)

		await expect.poll(held).toBe('a')

		fireEvent.click(from)

		await press.release()

		await expect.poll(rows).toEqual(['bcd', 'ea'])

		expect(document.querySelector('[role="dialog"]')).toBeNull()
	})

	it('drags a photo with a finger after a hold, and keeps the page still', async () => {
		const from = await photo('a')

		const start = center(from)

		const end = center(await photo('b'))

		const finger = makeFinger(from)

		finger('touchstart', start.x, start.y)

		await expect.poll(held).toBe('a')

		const move = finger('touchmove', end.x, end.y)

		expect(move.defaultPrevented).toBe(true)

		// dnd-kit moves the photo under the finger, and the photo that gives way shows the new place.
		await expect
			.poll(() => document.querySelector<HTMLElement>('[data-key="b"]')?.style.transform)
			.toContain('translate3d(-')

		finger('touchend', end.x, end.y)

		await expect.poll(rows).toEqual(['bac', 'de'])

		await waitFor(() => expect(swallowsClicks()).toBe(false))
	})

	it('opens the move menu on a longer hold, and closes it when the photo moves', async () => {
		const from = await photo('a')

		const start = center(from)

		const end = center(await photo('b'))

		const finger = makeFinger(from)

		const press = { pointerType: 'touch', isPrimary: true, clientX: start.x, clientY: start.y }

		fireEvent.pointerDown(from, press)

		finger('touchstart', start.x, start.y)

		const item = () => document.querySelector('[role="menuitem"]')

		await expect.poll(item).not.toBeNull()

		expect(held()).toBe('a')

		finger('touchmove', end.x, end.y)

		await expect.poll(item).toBeNull()

		expect(held()).toBe('a')

		finger('touchend', end.x, end.y)

		fireEvent.pointerUp(from, press)

		await waitFor(() => expect(swallowsClicks()).toBe(false))
	})

	it('leaves a swipe on a photo to the scroll of the page', async () => {
		const from = await photo('a')

		const { x, y } = center(from)

		const finger = makeFinger(from)

		finger('touchstart', x, y)

		expect(finger('touchmove', x, y - 20).defaultPrevented).toBe(false)

		// Longer than the hold that lifts a photo.
		await pause(400)

		expect(held()).toBeUndefined()

		finger('touchend', x, y - 20)
	})

	it('moves a lifted photo by one row with the down arrow key', async () => {
		const button = await photo('b')

		act(() => button.focus())

		await userEvent.keyboard(' {ArrowDown} ')

		await expect.poll(rows).toEqual(['acd', 'eb'])
	})
})

describe('FileUploadGrid focus on an upload (real browser)', () => {
	it('keeps the focus on a photo whose file becomes a stored photo', async () => {
		const file = new File(
			['<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>'],
			'a.svg',
			{ type: 'image/svg+xml' },
		)

		const grid = (value: FileUploadPhoto[]) => (
			<FileUploadGrid value={value} onValueChange={() => {}} />
		)

		const { rerender } = renderUI(grid([{ key: 'a', file }]))

		const button = await photo('a')

		act(() => button.focus())

		// An address that no case loaded before, so the load ends in a later task.
		const stored = url.replaceAll('%228%22', '%2216%22')

		rerender(grid([{ key: 'a', url: stored }]))

		expect(button).toHaveAttribute('aria-disabled', 'true')

		expect(getComputedStyle(button).cursor).toBe('default')

		expect(button).toHaveFocus()

		await expect.poll(() => button.hasAttribute('aria-disabled')).toBe(false)

		expect(button).toBeEnabled()

		expect(button).toHaveFocus()
	})
})

describe('FileUploadGrid with images that do not load (real browser)', () => {
	it('drags a photo', async () => {
		renderUI(
			<div style={{ width: 340 }}>
				<FileUploadGrid defaultValue={['a', 'b'].map((key) => ({ key, url: 'data:,' }))} />
			</div>,
		)

		await expect.poll(() => document.querySelector('[data-slot="lightbox-trigger"]')).toBeNull()

		const [from, to] = allBySlot(document.body, 'placeholder')

		const end = center(present(to, 'photo b'))

		const press = await drag(present(from, 'photo a'), center(present(from, 'photo a')), [end, end])

		await expect.poll(held).toBe('a')

		await press.release()

		await expect.poll(rows).toEqual(['ba'])
	})
})

describe('FileUploadGrid remove button (real browser)', () => {
	it.each(['ltr', 'rtl'])(
		'is round, with its center on the corner of the photo in %s text',
		(dir) => {
			const { container } = renderUI(
				<div dir={dir}>
					<FileUploadGrid defaultValue={[{ key: 'a', url }]} />
				</div>,
			)

			const tile = getSlot(container, 'file-upload-tile')

			const photo = tile.getBoundingClientRect()

			const remove = getSlot(container, 'file-upload-remove')

			const { width, height } = remove.getBoundingClientRect()

			expect(width).toBe(height)

			expect(Number.parseFloat(getComputedStyle(remove).borderRadius)).toBeGreaterThanOrEqual(
				width / 2,
			)

			// The middle of a rounded corner is inside the square corner, by this length on each axis.
			const inset =
				Number.parseFloat(getComputedStyle(tile).borderTopLeftRadius) * (1 - Math.SQRT1_2)

			const at = center(remove)

			expect(at.y).toBeNear(photo.top + inset, HALF_PIXEL)

			expect(at.x).toBeNear(dir === 'ltr' ? photo.right - inset : photo.left + inset, HALF_PIXEL)

			const icon = center(present(remove.querySelector('svg'), 'icon'))

			expect(icon.x).toBeNear(at.x, HALF_PIXEL)

			expect(icon.y).toBeNear(at.y, HALF_PIXEL)
		},
	)

	it('stays in the box of the grid, so a panel that clips does not cut it', () => {
		const { container } = renderUI(<FileUploadGrid defaultValue={[{ key: 'a', url }]} />)

		const grid = getSlot(container, 'file-upload-grid').getBoundingClientRect()

		expect(
			getSlot(container, 'file-upload-remove').getBoundingClientRect().top,
		).toBeGreaterThanOrEqual(grid.top)
	})
})
