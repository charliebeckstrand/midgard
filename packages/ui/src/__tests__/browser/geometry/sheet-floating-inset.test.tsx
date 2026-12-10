import type { CSSProperties } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Sheet, SheetBody, SheetPanel } from '../../../components/sheet'
import { frames, getSlot, present, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { openSheet } from '../helpers/open-sheet'

/**
 * Real-browser check of the insets of a floating sheet.
 *
 * A floating sheet stands 1rem in from each edge of the screen, on each side,
 * and rounds each corner. A floating `left` sheet on a phone filled the width
 * and also stood 1rem in from its edge, so it ran 1rem off the far edge. A
 * floating `top` or `bottom` sheet met the edges at its sides. jsdom lays
 * nothing out, so only a real browser shows it.
 *
 * The case reads the layout box (`offset*`), not the client box, so the slide
 * transform does not move it.
 */

/** The inset that a floating sheet keeps from each edge, in pixels: 1rem. */
const INSET = 16

/** Unequal insets at the top and the bottom edge, in pixels. */
const UNEQUAL = { top: 40, bottom: 24 }

/** The {@link UNEQUAL} insets, as the style of a panel. */
const UNEQUAL_STYLE = {
	'--ui-sheet-top': `${UNEQUAL.top}px`,
	'--ui-sheet-bottom': `${UNEQUAL.bottom}px`,
} as CSSProperties

/** Renders an open floating sheet and returns the panel and its gap to each edge of the box that it docks in. */
async function openFloating(side: 'right' | 'left' | 'top' | 'bottom', tall = false) {
	const insets = tall ? UNEQUAL_STYLE : undefined

	renderUI(
		<Sheet open onOpenChange={() => {}}>
			<SheetPanel side={side} layout="floating" aria-label="Floating" style={insets}>
				<SheetBody>{tall ? <div className="h-[200vh]">Body</div> : 'Body'}</SheetBody>
			</SheetPanel>
		</Sheet>,
	)

	await frames()

	const panel = getSlot(document.body, 'sheet')

	const dock = present(panel.offsetParent as HTMLElement | null, 'dock')

	return {
		panel,
		left: panel.offsetLeft,
		top: panel.offsetTop,
		right: dock.clientWidth - panel.offsetLeft - panel.offsetWidth,
		bottom: dock.clientHeight - panel.offsetTop - panel.offsetHeight,
	}
}

describe('floating sheet insets (real browser)', () => {
	// A phone, where the named width steps do not cap the panel.
	beforeAll(() => page.viewport(390, 800))

	it.each(['right', 'left'] as const)('stands a %s sheet 1rem in from each edge', async (side) => {
		const box = await openFloating(side)

		for (const edge of ['left', 'top', 'right', 'bottom'] as const) {
			expect(box[edge], edge).toBeNear(INSET, HALF_PIXEL)
		}

		expect(getComputedStyle(box.panel).borderRadius).not.toBe('0px')
	})

	it.each(['top', 'bottom'] as const)(
		'stands a %s sheet 1rem in from its edge and its sides',
		async (side) => {
			const box = await openFloating(side)

			for (const edge of ['left', 'right', side] as const) {
				expect(box[edge], edge).toBeNear(INSET, HALF_PIXEL)
			}

			expect(getComputedStyle(box.panel).borderRadius).not.toBe('0px')
		},
	)

	// The insets stand in for a notch and a home indicator of unequal size, which
	// a page with `viewport-fit=cover` gets on a phone.
	it.each(['top', 'bottom'] as const)(
		'stops a tall %s sheet clear of the inset at each edge',
		async (side) => {
			const box = await openFloating(side, true)

			expect(box.top).toBeNear(UNEQUAL.top, HALF_PIXEL)

			expect(box.bottom).toBeNear(UNEQUAL.bottom, HALF_PIXEL)
		},
	)

	// The drag ceiling (`sheetCeiling`) reads the same two insets as the cap, so
	// a sheet dragged all the way out reports the height that it draws.
	it.each([
		['top', 1],
		['bottom', -1],
	] as const)('drags a %s sheet out to the inset at each edge', async (side, toward) => {
		const { panel, dragBy } = await openSheet(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel
					handle
					side={side}
					layout="floating"
					aria-label="Floating"
					style={UNEQUAL_STYLE}
				>
					<SheetBody>Body</SheetBody>
				</SheetPanel>
			</Sheet>,
		)

		const held = await dragBy(0, toward * 1000)

		await held.release()

		await frames()

		const box = panel.getBoundingClientRect()

		expect(box.top).toBeNear(UNEQUAL.top, HALF_PIXEL)

		expect(window.innerHeight - box.bottom).toBeNear(UNEQUAL.bottom, HALF_PIXEL)

		// The ceiling that the splitter reports, as a share of the screen in percent.
		const ceiling = Number(getSlot(document.body, 'sheet-handle').getAttribute('aria-valuemax'))

		expect(box.height).toBeNear((ceiling / 100) * window.innerHeight, HALF_PIXEL)
	})
})
