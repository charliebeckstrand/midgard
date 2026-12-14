import { describe, expect, it } from 'vitest'
import {
	Collapse,
	CollapseIndicator,
	CollapsePanel,
	CollapseTrigger,
} from '../../components/collapse'
import { present, renderUI, screen } from '../helpers'

/**
 * A Collapse in the panel of another Collapse keeps its own look. The color of
 * its trigger and the turn of its indicator come from its own state, not from
 * the state of the outer Collapse.
 *
 * Runs in the real browser, because jsdom loads no stylesheet and cannot compute
 * a look.
 */
describe('a nested Collapse (real browser)', () => {
	function Nested({ inner }: { inner: boolean }) {
		return (
			<>
				<Collapse defaultOpen>
					<CollapseTrigger>
						Outer
						<CollapseIndicator />
					</CollapseTrigger>
					<CollapsePanel>
						<Collapse defaultOpen={inner}>
							<CollapseTrigger>
								Inner
								<CollapseIndicator />
							</CollapseTrigger>
							<CollapsePanel>Inner panel</CollapsePanel>
						</Collapse>
					</CollapsePanel>
				</Collapse>

				<Collapse>
					<CollapseTrigger>
						Closed
						<CollapseIndicator />
					</CollapseTrigger>
					<CollapsePanel>Closed panel</CollapsePanel>
				</Collapse>
			</>
		)
	}

	/** The text color of a trigger, and the rotation of its indicator. */
	function look(name: string) {
		const trigger = screen.getByRole('button', { name })

		const indicator = present(trigger.querySelector('svg'), `${name} indicator`)

		return { color: getComputedStyle(trigger).color, rotate: getComputedStyle(indicator).rotate }
	}

	it('gives a closed inner trigger the look of a closed trigger', () => {
		renderUI(<Nested inner={false} />)

		expect(look('Inner')).toEqual(look('Closed'))

		// The open trigger keeps the open color and turn, so the match above is not a
		// match of two defaults.
		const open = look('Outer')
		const closed = look('Closed')

		expect(open.color).not.toBe(closed.color)

		expect(open.rotate).not.toBe(closed.rotate)
	})

	it('gives an open inner trigger the look of an open trigger', () => {
		renderUI(<Nested inner />)

		expect(look('Inner')).toEqual(look('Outer'))
	})
})
