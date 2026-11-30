import { describe, expect, it } from 'vitest'
import { Reveal } from '../../../primitives/reveal'
import { getSlot, renderUI, screen } from '../../helpers'

/**
 * `Reveal`'s content layer is a plain block `div`, so **an inline-level child sits in a line
 * box and a block-level one does not**, which decides whether the reveal is the height of what
 * it holds.
 *
 * A 20px `inline-flex` control in a reveal, in a host with `text-base`, makes a reveal taller
 * than the control. The line box takes its height from the *inherited* `line-height` (24px), not
 * from the control, and the control sits on the baseline of that line box. In a row of controls
 * centred with `items-center`, that control then reads two pixels high.
 *
 * The block layer is kept on purpose. A `grid` or `flex` layer would blockify the child, but it
 * would also stretch an inline child or fit a block child to its content, and change its width.
 * The rule is on `children` in the TSDoc of `Reveal`: give an inline child `block` or `flex`. A
 * block wrapper does not help, because the child still sits in a line box inside it.
 *
 * Only a real browser can see this: jsdom reports no line boxes.
 */

/** A 20px-tall control, at a type step shorter than the 24px line-height it will inherit. */
function control(display: 'inline-flex' | 'flex w-fit') {
	return (
		<span data-testid="control" className={`${display} items-center gap-1 text-sm`}>
			Why did this escalate?
		</span>
	)
}

function heights(display: 'inline-flex' | 'flex w-fit') {
	const { container } = renderUI(
		// `text-base` on the host gives the inherited line-height of 24px. That line-height is
		// the whole mechanism, and a host that set none would inherit the same 16px/24px from
		// the document and prove nothing about where it came from.
		<div className="text-base">
			<Reveal loading={false} fallback={<span>…</span>}>
				{control(display)}
			</Reveal>
		</div>,
	)

	const reveal = getSlot(container, 'reveal')

	const child = screen.getByTestId('control')

	return {
		reveal: Math.round(reveal.getBoundingClientRect().height),
		child: Math.round(child.getBoundingClientRect().height),
	}
}

describe('Reveal and its child’s line box', () => {
	it('reserves the inherited line box around an inline child, standing taller than it', () => {
		const { reveal, child } = heights('inline-flex')

		expect(child).toBe(20)

		expect(reveal).toBeGreaterThan(child)
	})

	it('is exactly its child’s height when that child is block-level', () => {
		const { reveal, child } = heights('flex w-fit')

		expect(child).toBe(20)

		expect(reveal).toBe(child)
	})
})
