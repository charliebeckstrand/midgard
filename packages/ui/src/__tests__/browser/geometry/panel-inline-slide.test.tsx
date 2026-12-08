import { describe, expect, it } from 'vitest'
import { ugoki } from '../../../recipes/kiso'
import { renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { withoutDir } from '../../helpers/without-dir'

type Direction = 'ltr' | 'rtl'

const WIDTH = 200

/** Each style rule of the page, also the rules inside a layer or a media rule. */
function styleRules(): CSSStyleRule[] {
	const rules: CSSStyleRule[] = []

	const walk = (list: CSSRuleList) => {
		for (const rule of list) {
			if (rule instanceof CSSStyleRule) rules.push(rule)

			if ('cssRules' in rule) walk(rule.cssRules as CSSRuleList)
		}
	}

	for (const sheet of document.styleSheets) walk(sheet.cssRules)

	return rules
}

/**
 * The `start` and `end` slides of a panel take their sign from the CSS, so the
 * server markup slides from the correct edge with no read of the direction.
 * A box at the first frame of each slide, with no animation, shows where the
 * slide starts.
 *
 * Rides the real browser because jsdom does not resolve a custom property in
 * a transform.
 */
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

		const rule = styleRules().find(
			(candidate) => candidate.style.getPropertyValue('--ui-inline-sign').trim() === '-1',
		)

		const selector = withoutDir(rule?.selectorText ?? '')

		expect(selector, 'the browser drops the rule').not.toBe('')

		expect([
			screen.getByTestId('rtl').matches(selector),
			screen.getByTestId('ltr').matches(selector),
		]).toEqual([true, false])
	})
})
