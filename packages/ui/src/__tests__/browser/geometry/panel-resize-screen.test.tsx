import { useState } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Sheet, SheetBody, SheetPanel } from '../../../components/sheet'
import { act, getSlot, renderUI, waitFor } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A panel that the reader resized, in a box that changes its size while the
 * panel is open. The box stands in for the screen of a phone that turns, or of
 * a window that narrows, because the file keeps one window size. The panel kept
 * its size in pixels, so its grip went out of the box. Real layout, so real
 * browser.
 */
describe('a resized panel in a box that changes (real browser)', () => {
	type Side = 'start' | 'end'

	type Size = { width: number; height: number }

	// The box has its size before the panel mounts. The panel measures at its mount, and a
	// later size gets to the range of the grip only after the next layout.
	function Boxed({ size, sheet }: { size: Size; sheet?: Side }) {
		const [box, setBox] = useState<HTMLDivElement | null>(null)

		const panel = sheet ? (
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel handle side={sheet} container={box} aria-label="Details">
					<SheetBody>Body</SheetBody>
				</SheetPanel>
			</Sheet>
		) : (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel handle height="half" container={box} aria-label="Filters">
					<DrawerTitle>Filters</DrawerTitle>
					<DrawerBody>Body</DrawerBody>
				</DrawerPanel>
			</Drawer>
		)

		return (
			<div ref={setBox} data-testid="box" style={{ position: 'fixed', top: 0, left: 0, ...size }}>
				{box && panel}
			</div>
		)
	}

	/** Renders the panel in a box of the given size, and gives the call that resizes the box. */
	async function renderBoxed(size: Size, sheet?: Side) {
		const { getByTestId } = renderUI(<Boxed size={size} sheet={sheet} />)

		const box = getByTestId('box')

		const turn = (width: number, height: number) => {
			box.style.width = `${width}px`

			box.style.height = `${height}px`
		}

		const slot = sheet ? 'sheet' : 'drawer'

		const panel = await waitFor(() => getSlot(document.body, slot))

		const handle = getSlot(document.body, `${slot}-handle`)

		const press = async (keys: string) => {
			act(() => handle.focus())

			await userEvent.keyboard(keys)
		}

		return { panel, handle, turn, press }
	}

	beforeAll(() => page.viewport(1200, 900))

	it('keeps a drawer in the box when it turns, and gives its size back after', async () => {
		const { panel, handle, turn, press } = await renderBoxed({ width: 414, height: 880 })

		await press('{ArrowUp}{ArrowUp}{ArrowUp}')

		const { height } = panel.style

		expect(Number.parseFloat(height)).toBeGreaterThan(600)

		turn(880, 414)

		await waitFor(() => expect(panel.getBoundingClientRect().top).toBeNear(0, HALF_PIXEL))

		// A press with no move changes neither the drawn size nor the size to give back.
		await userEvent.click(handle)

		expect(panel.style.height).toBe('414px')

		turn(414, 880)

		await waitFor(() => expect(panel.style.height).toBe(height))
	})

	it('squares the corners of a drawer only while it stands at the top of the box', async () => {
		const { panel, turn, press } = await renderBoxed({ width: 414, height: 600 })

		await press('{End}')

		await waitFor(() => expect(panel).toHaveAttribute('data-full'))

		turn(414, 880)

		await waitFor(() => expect(panel).not.toHaveAttribute('data-full'))
	})

	it.each<Side>(['start', 'end'])(
		'keeps the inset of a sheet on the %s edge when the box narrows',
		async (side) => {
			const { panel, turn, press } = await renderBoxed({ width: 1100, height: 800 }, side)

			await press('{End}')

			turn(700, 800)

			await waitFor(() => {
				const box = panel.getBoundingClientRect()

				expect(box.left).toBeGreaterThan(0)

				expect(box.left).toBeNear(700 - box.right, HALF_PIXEL)
			})
		},
	)
})
