import { describe, expect, it } from 'vitest'
import { ugoki } from '../../../recipes/kiso'
import { renderUI, screen } from '../../helpers'
import { appliedRules, setsProperty } from '../../helpers/applied-rules'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

type Direction = 'ltr' | 'rtl'

const WIDTH = 200

describe('the inline slide of a panel (real browser)', () => {
	it.each([
		['start', 'ltr', -WIDTH],
		['start', 'rtl', WIDTH],
		['end', 'ltr', WIDTH],
		['end', 'rtl', -WIDTH],
	] as const)('starts the %s slide off its edge (%s)', (side, dir: Direction, shift) => {
		renderUI(
			<div dir={dir}>
				<div
					data-testid="box"
					className={ugoki.inlineSign}
					style={{ width: WIDTH, height: 10, transform: ugoki.panel[side].initial.transform }}
				/>
				<div data-testid="rest" style={{ width: WIDTH, height: 10 }} />
			</div>,
		)

		const moved =
			screen.getByTestId('box').getBoundingClientRect().left -
			screen.getByTestId('rest').getBoundingClientRect().left

		expect(moved).toBeNear(shift, HALF_PIXEL)
	})

	it('gives the sign of the nearest direction, also inside a box of the other direction', () => {
		renderUI(
			<>
				<div dir="rtl" data-testid="rtl" className={ugoki.inlineSign} />
				<div dir="ltr" data-testid="ltr" className={ugoki.inlineSign} />
				<div dir="rtl">
					<div dir="ltr" data-testid="nested" className={ugoki.inlineSign} />
				</div>
			</>,
		)

		const sign = (id: string) =>
			getComputedStyle(screen.getByTestId(id)).getPropertyValue('--ui-inline-sign').trim()

		expect(['rtl', 'ltr', 'nested'].map(sign)).toEqual(['-1', '1', '1'])
	})

	it('gives the right-to-left sign in a browser with no `:dir()`', () => {
		renderUI(
			<>
				<div dir="rtl">
					<div data-testid="rtl" className={ugoki.inlineSign} />
				</div>
				<div dir="ltr">
					<div data-testid="ltr" className={ugoki.inlineSign} />
				</div>
			</>,
		)

		const rules = [...document.styleSheets].flatMap((sheet) => appliedRules(sheet.cssRules, false))

		const negative = (id: string) =>
			setsProperty(screen.getByTestId(id), rules, '--ui-inline-sign', '-1')

		expect(['rtl', 'ltr'].map(negative)).toEqual([true, false])
	})
})
