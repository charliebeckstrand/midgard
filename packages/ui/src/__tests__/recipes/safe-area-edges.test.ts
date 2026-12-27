// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { k as dialog } from '../../recipes/kata/dialog'
import { k as drawer } from '../../recipes/kata/drawer'
import { k as sheet } from '../../recipes/kata/sheet'
import { k as toast } from '../../recipes/kata/toast'

/**
 * Each surface that sits on a screen edge keeps its content clear of the safe-area inset.
 *
 * Without `viewport-fit=cover` each inset is zero. In a page with it, such as a home-screen web
 * app, a drawer footer sat on the home indicator. This reads the resolved class of each surface,
 * so a merge that drops the inset fails here.
 */
describe('safe-area insets on edge surfaces', () => {
	const bottom = 'env(safe-area-inset-bottom)'

	it('pads each sheet side on the edge it meets', () => {
		expect(sheet({ side: 'top', layout: 'flush' }).base).toContain('pt-[env(safe-area-inset-top)]')

		// A sheet on a side meets the top edge and the bottom edge.
		for (const side of ['right', 'left', 'start', 'end'] as const) {
			const { base } = sheet({ side, layout: 'flush' })

			expect(base).toContain('pt-[env(safe-area-inset-top)]')

			expect(base).toContain(bottom)
		}
	})

	it('floats each sheet clear of the inset at the top and the bottom edge', () => {
		const classes = sheet({ side: 'right', layout: 'floating' }).base.split(' ')

		expect(classes).toContain('[--ui-sheet-top:max(1rem,env(safe-area-inset-top))]')

		expect(classes).toContain(`[--ui-sheet-bottom:max(1rem,${bottom})]`)

		expect(classes).toContain('top-(--ui-sheet-top)')

		expect(classes).toContain('bottom-(--ui-sheet-bottom)')

		expect(sheet({ side: 'top', layout: 'floating' }).base).toContain('top-(--ui-sheet-top)')

		expect(sheet({ side: 'bottom', layout: 'floating' }).base).toContain(
			'bottom-(--ui-sheet-bottom)',
		)
	})

	// `browser/density-contract.test.tsx` holds the gap in a real browser.
	it('floats the dialog clear of the home indicator at each align', () => {
		for (const align of ['bottom', 'center', 'top'] as const) {
			expect(dialog({ align }).base).toContain(`bottom-[max(1rem,${bottom})]`)
		}
	})

	it('pads each drawer height by the inset alone', () => {
		for (const height of ['auto', 'fit', 'half', 'full'] as const) {
			expect(drawer({ height }).base).toContain(`pb-[${bottom}]`)
		}

		expect(sheet({ side: 'bottom', layout: 'flush' }).base).toContain(`pb-[${bottom}]`)
	})

	// The scroll clips at its own edge and takes presses, so it pads that edge only.
	it.each([
		'top',
		'top-left',
		'top-right',
		'top-start',
		'top-end',
		'bottom',
		'bottom-left',
		'bottom-right',
		'bottom-start',
		'bottom-end',
	] as const)('pads the toast stack at both ends, at %s', (position) => {
		const { base, scroll } = toast({ position })

		const [top, end] = position.startsWith('top') ? [scroll, base] : [base, scroll]

		expect(top).toContain('env(safe-area-inset-top)')

		expect(top).not.toContain(bottom)

		expect(end).toContain(bottom)

		expect(end).not.toContain('env(safe-area-inset-top)')
	})
})
