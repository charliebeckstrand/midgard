import { describe, expect, it } from 'vitest'
import { mirror } from '../../recipes/kata/icon'
import { renderUI, screen } from '../helpers'
import { appliedRules, setsProperty } from '../helpers/applied-rules'

// The `rtl` and `ltr` variants of `core/direction/variants.ts` read the
// direction of the nearest `dir` attribute. A box inside a box of the other
// direction takes its own direction, not the direction of the outer box.

/** The class of a box that the `ltr` variant marks. */
const LTR_PROBE = 'ltr:[--probe:1]'

/** Boxes in each direction, and a box inside a box of the other direction. */
function renderBoxes(className: string) {
	renderUI(
		<>
			<div dir="rtl" data-testid="rtl" className={className} />
			<div dir="ltr" data-testid="ltr" className={className} />
			<div dir="rtl">
				<div dir="ltr" data-testid="ltr-in-rtl" className={className} />
			</div>
			<div dir="ltr">
				<div dir="rtl" data-testid="rtl-in-ltr" className={className} />
			</div>
		</>,
	)
}

const IDS = ['rtl', 'ltr', 'ltr-in-rtl', 'rtl-in-ltr']

describe('the direction variants (real browser)', () => {
	it('mirrors only a box whose nearest direction is right-to-left', () => {
		renderBoxes(mirror)

		const mirrored = (id: string) => getComputedStyle(screen.getByTestId(id)).scale.startsWith('-1')

		expect(IDS.map(mirrored)).toEqual([true, false, false, true])
	})

	it('marks only a box whose nearest direction is left-to-right', () => {
		renderBoxes(LTR_PROBE)

		const marked = (id: string) =>
			getComputedStyle(screen.getByTestId(id)).getPropertyValue('--probe').trim() === '1'

		expect(IDS.map(marked)).toEqual([false, true, true, false])
	})

	it('swaps the inline widths of a scroll fade only in a right-to-left box', () => {
		renderBoxes('scroll-fade-inline [--scroll-fade-start:0.5rem] [--scroll-fade-end:0px]')

		// The box is not a scroll container, so no animation sets the widths.
		const position = (id: string) =>
			getComputedStyle(screen.getByTestId(id)).maskPosition.split(' ')[0]

		expect(IDS.map(position)).toEqual(['-24px', '-16px', '-16px', '-24px'])
	})

	it('reads a `dir` attribute on an ancestor in a browser with no `:dir()`', () => {
		renderUI(
			<>
				<div dir="rtl">
					<div data-testid="rtl" className={LTR_PROBE} />
				</div>
				<div dir="ltr">
					<div data-testid="ltr" className={LTR_PROBE} />
				</div>
			</>,
		)

		const rules = [...document.styleSheets].flatMap((sheet) => appliedRules(sheet.cssRules, false))

		const marked = (id: string) => setsProperty(screen.getByTestId(id), rules, '--probe', '1')

		expect(['rtl', 'ltr'].map(marked)).toEqual([false, true])
	})
})
