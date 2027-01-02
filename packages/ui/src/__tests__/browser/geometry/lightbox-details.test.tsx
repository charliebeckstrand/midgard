import { Info } from 'lucide-react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { IconButton } from '../../../components/icon-button'
import { Lightbox, LightboxAside, LightboxEdge } from '../../../components/lightbox'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { createFixedStore } from '../../../utilities/emitter'
import { getSlot, present, renderUI, screen } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'
import { fieldPhoto } from '../helpers/lightbox'

/**
 * The layout of a `Lightbox` with details: where the content, the edge, the aside, and the
 * close button are, and the fill of the close button over a zoomed photo. The gap of the
 * actions on a coarse pointer is in `coarse/lightbox-actions.test.tsx`.
 *
 * Rides the real browser because jsdom lays nothing out.
 */

const photo = fieldPhoto('white')

/** The height of the content in each case. */
const ROOM = 68

/** The bottom of the close button. */
const CLOSE_LINE = 46

/** Renders the open viewer, and gives its photo, its content, and its close button. */
function renderViewer(asideHeight?: number, contentHeight = ROOM, open = true) {
	renderUI(
		<ReducedMotionContext value={createFixedStore(true)}>
			<Lightbox
				photos={[photo]}
				defaultIndex={0}
				details={{
					fallback: 'No photo',
					actions: (
						<>
							<IconButton variant="flush" aria-label="Facts" icon={Info} />
							<IconButton variant="flush" aria-label="Menu" icon={Info} />
						</>
					),
					content: (
						<>
							<LightboxEdge>
								{/* As long as the edge lets it be. */}
								<button
									type="button"
									style={{
										position: 'absolute',
										insetInlineStart: 0,
										width: 'var(--edge-room)',
										pointerEvents: 'auto',
									}}
								>
									Record
								</button>
							</LightboxEdge>
							{asideHeight !== undefined && (
								<LightboxAside open={open} onClose={() => {}}>
									<div style={{ overflowY: 'auto' }}>
										<button type="button" style={{ height: asideHeight }}>
											Tracks
										</button>
									</div>
								</LightboxAside>
							)}
							{/* After the aside, which goes under it on a narrow screen. */}
							<p style={{ height: contentHeight }}>Title</p>
						</>
					),
				}}
			/>
		</ReducedMotionContext>,
	)

	return {
		cover: screen.getByRole('img', { name: photo.alt }),
		panel: getSlot(document, 'lightbox-details'),
		close: screen.getByRole('button', { name: 'Close' }),
	}
}

/** The box of an element when its moves are over. */
async function settle(element: Element) {
	await Promise.all(
		[getSlot(document, 'lightbox')].flatMap((viewer) =>
			viewer.getAnimations({ subtree: true }).map((animation) => animation.finished),
		),
	)

	return element.getBoundingClientRect()
}

const SCREENS = [
	{ width: 390, height: 664, beside: false },
	{ width: 895, height: 768, beside: false },
	{ width: 896, height: 768, beside: true },
	{ width: 1440, height: 900, beside: true },
	{ width: 844, height: 390, beside: true },
]

describe.for(SCREENS)('Lightbox details at $width by $height (real browser)', (screenSize) => {
	const { width, height, beside } = screenSize

	beforeAll(() => page.viewport(width, height))

	it('has the content under the photo, and the two in the middle of the height', async () => {
		const { cover, panel } = renderViewer()

		const box = await settle(cover)

		const content = panel.getBoundingClientRect()

		expect(content.top).toBeNear(box.bottom, PIXEL)

		expect(content.left).toBeNear(box.left, PIXEL)

		expect(box.top).toBeNear(height - box.bottom - ROOM, PIXEL)
	})

	it('has the edge at the end of the photo, and the two in the middle of the width', async () => {
		const { cover } = renderViewer()

		const box = await settle(cover)

		const edge = getSlot(document, 'lightbox-edge').getBoundingClientRect()

		expect(edge.left).toBeNear(box.right, PIXEL)

		expect(edge.top).toBeNear(box.top, PIXEL)

		expect(edge.height).toBeNear(box.height, PIXEL)

		// The viewer centers the photo with the part of the edge that shows at rest.
		expect(box.left).toBeNear(width - box.left - box.width * (beside ? 1.25 : 1.475), PIXEL)

		expect(edge.right).toBeLessThanOrEqual(width)
	})

	it('lets the edge come out to the margin of the page', async () => {
		renderViewer()

		// The edge shows when the photo fades in, and it then comes out.
		const record = await screen.findByRole('button', { name: 'Record' })

		const box = await settle(record)

		expect(width - box.right).toBeNear(20, PIXEL)

		// A point that the edge clips does not hit the record.
		expect(document.elementFromPoint(box.right - 2, box.top + 2)).toBe(record)

		expect(document.documentElement.scrollWidth).toBe(width)
	})

	it('reaches the corner, the edge, and then the content with Tab', async () => {
		renderViewer(40)

		// The edge shows when the photo fades in.
		await screen.findByRole('button', { name: 'Record' })

		await expect.poll(() => document.activeElement).toBe(getSlot(document, 'lightbox'))

		for (const name of ['Facts', 'Menu', 'Close', 'Record', 'Tracks']) {
			await userEvent.keyboard('{Tab}')

			expect(screen.getByRole('button', { name })).toHaveFocus()
		}
	})

	it('moves to make room for the aside', async () => {
		const { cover } = renderViewer(40)

		const box = await settle(cover)

		const aside = getSlot(document, 'lightbox-aside').getBoundingClientRect()

		const edge = getSlot(document, 'lightbox-edge').getBoundingClientRect()

		expect(edge.left).toBeNear(box.right, PIXEL)

		const tracks = screen.getByText('Tracks')

		const { left, top } = tracks.getBoundingClientRect()

		// The aside lets a press through to the stage, but its child takes one.
		expect(document.elementFromPoint(left + 5, top + 5)).toBe(tracks)

		if (beside) {
			const list = screen.getByText('Tracks').getBoundingClientRect()

			expect(list.top + list.bottom).toBeNear(height, 2 * PIXEL)

			expect(aside.left).toBeGreaterThanOrEqual(edge.right - PIXEL)

			expect(box.left).toBeNear(width - aside.right, PIXEL)
		} else {
			expect(aside.top).toBeNear(box.bottom + ROOM, PIXEL)

			// The content ends at the margin of the page, and so does an edge that comes out 47.5%.
			expect(box.right + box.width * 0.475).toBeNear(width - box.left, PIXEL)

			expect(aside.right).toBeNear(width - box.left, PIXEL)
		}
	})

	// The second content is higher than its room, as a title of many lines is.
	it.for([ROOM, 200])(
		'keeps the photo in its place with a content of %s px',
		async (contentHeight) => {
			const { cover } = renderViewer(40, contentHeight)

			const { top, bottom } = await settle(cover)

			if (beside) {
				expect(top).toBeNear(height - bottom - ROOM, 2 * PIXEL)

				return
			}

			// The place under the close button, for a short aside and for a long one.
			const start = Math.min(76, Math.max(56, height * 0.07))

			expect(top).toBeNear(start, PIXEL)

			screen.getByText('Tracks').style.height = '2000px'

			expect((await settle(cover)).top).toBeNear(start, PIXEL)

			const list = present(screen.getByText('Tracks').parentElement, 'the list')

			// The whole list is on the screen, so the reader can scroll to its end.
			expect(list.getBoundingClientRect().bottom).toBeNear(height, PIXEL)
		},
	)

	it('hides a closed aside only beside the photo', async () => {
		const { cover } = renderViewer(40, ROOM, false)

		const box = await settle(cover)

		expect(screen.getByText('Tracks').checkVisibility()).toBe(!beside)

		// The photo does not make room for it.
		if (beside) expect(box.left).toBeNear(width - box.left - box.width * 1.25, PIXEL)
	})

	it.for([undefined, 2000])(
		'has the actions in the line of the close button, with an aside of %s px',
		async (asideHeight) => {
			const { cover, close } = renderViewer(asideHeight)

			await settle(cover)

			const [facts, menu, x] = [
				screen.getByRole('button', { name: 'Facts' }),
				screen.getByRole('button', { name: 'Menu' }),
				close,
			].map((button) => present(button.querySelector('svg'), 'icon').getBoundingClientRect())

			if (!facts || !menu || !x) throw new Error('An icon is missing.')

			expect(facts.top).toBeNear(x.top, PIXEL)

			expect(menu.top).toBeNear(x.top, PIXEL)

			// The three icons have one distance.
			expect(x.left - menu.left).toBeNear(menu.left - facts.left, PIXEL)

			if (asideHeight === undefined) return

			const list = present(screen.getByText('Tracks').parentElement, 'the list')

			expect(list.getBoundingClientRect().top).toBeGreaterThanOrEqual(x.bottom)
		},
	)

	it('scrolls an aside only when it does not fit, with the same space above and below it', async () => {
		// Almost all the height between the two spaces.
		const fits = beside ? height - 2 * CLOSE_LINE - 10 : 60

		const { cover } = renderViewer(fits)

		await settle(cover)

		const list = present(screen.getByText('Tracks').parentElement, 'the list')

		expect(list.scrollHeight).toBe(list.clientHeight)

		screen.getByText('Tracks').style.height = '2000px'

		expect(list.scrollHeight).toBe(2000)

		await expect
			.poll(async () => (await settle(list)).bottom)
			.toBeNear(beside ? height - CLOSE_LINE : height, PIXEL)

		if (beside) expect(list.getBoundingClientRect().top).toBeNear(CLOSE_LINE, PIXEL)
	})
})

describe('Lightbox details on a small phone (real browser)', () => {
	beforeAll(() => page.viewport(375, 553))

	it('makes the photo smaller for the aside, and keeps the width of the content', async () => {
		const { cover, panel } = renderViewer(2000)

		const box = await settle(cover)

		expect(box.width).toBeLessThan((375 - 40) / 1.475)

		expect(getSlot(document, 'lightbox-aside').clientHeight).toBeGreaterThanOrEqual(192)

		expect(box.left).toBeNear(20, PIXEL)

		expect(panel.getBoundingClientRect().width).toBeNear(335, PIXEL)
	})
})

describe.for([
	{ width: 390, height: 664 },
	{ width: 844, height: 390 },
	{ width: 1440, height: 900 },
])('Lightbox close button at $width by $height (real browser)', ({ width, height }) => {
	beforeAll(() => page.viewport(width, height))

	it('is in the top corner of the screen, clear of the photo and the aside', async () => {
		const { cover, close } = renderViewer(2000)

		await settle(cover)

		const box = close.getBoundingClientRect()

		expect({ top: box.top, end: width - box.right }).toEqual({ top: 16, end: 16 })

		const icon = present(close.querySelector('svg'), 'icon').getBoundingClientRect()

		expect(icon.top).toBe(width - icon.right)

		for (const other of [cover, getSlot(document, 'lightbox-aside')].map((element) =>
			element.getBoundingClientRect(),
		)) {
			expect(box.bottom <= other.top || box.left >= other.right).toBe(true)
		}
	})

	it.each(['Facts', 'Menu', 'Record'])(
		'keeps the focus on %s at a zoom key, and does not zoom',
		async (name) => {
			renderViewer()

			const button = await screen.findByRole('button', { name })

			button.focus()

			await userEvent.keyboard('{=}')

			expect(document.querySelector('[data-zoomed]')).toBeNull()

			expect(button).toHaveFocus()
		},
	)

	it('has a fill only while a zoomed photo can be under it', async () => {
		const { close } = renderViewer()

		const fill = () => getComputedStyle(close).backgroundColor

		expect(fill()).toBe('rgba(0, 0, 0, 0)')

		await userEvent.keyboard('{=>4/}')

		await expect.poll(fill).not.toBe('rgba(0, 0, 0, 0)')

		await userEvent.keyboard('0')

		await expect.poll(fill).toBe('rgba(0, 0, 0, 0)')
	})
})
