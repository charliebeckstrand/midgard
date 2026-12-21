import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import {
	DescriptionDetails,
	DescriptionList,
	DescriptionTerm,
} from '../../../components/description-list'
import type { DensityLevel } from '../../../providers/density'
import { DensityProvider, densityLevels } from '../../../providers/density'
import { getSlot, present, renderUI } from '../../helpers'

/**
 * The text, the cell padding, and the row pitch of a DescriptionList take the
 * step of the nearest density scope, in each `variant`. Before, they kept one
 * size at each step (V49). A `separated` pair pads each side of its 1px
 * divider, and a `plain` pair after the first pads only its top. No list pads
 * its outer edges. Before, a `separated` list padded the top of its first pair
 * and the bottom of its last pair. This padding added to the gap of its parent.
 * `skeleton-parity.test.tsx` holds the skeleton to the list at each step.
 */

// The wide layout of a horizontal list starts at the `sm` breakpoint.
beforeAll(() => page.viewport(1024, 768))

const levels = densityLevels.map(({ value }) => value)

const EXPECTED = {
	separated: {
		compact: { text: 12, pitch: 41, padding: 10, termGap: 10, detailsGap: 3 },
		snug: { text: 14, pitch: 47, padding: 12, termGap: 12, detailsGap: 4 },
		loose: { text: 16, pitch: 53, padding: 14, termGap: 14, detailsGap: 5 },
	},
	plain: {
		compact: { text: 12, pitch: 32, padding: 12, termGap: 12, detailsGap: 3 },
		snug: { text: 14, pitch: 38, padding: 16, termGap: 16, detailsGap: 4 },
		loose: { text: 16, pitch: 44, padding: 20, termGap: 20, detailsGap: 5 },
	},
} as const

const variants = ['separated', 'plain'] as const

type Variant = (typeof variants)[number]

const list = (variant: Variant, orientation: 'horizontal' | 'vertical') => (
	<DescriptionList variant={variant} orientation={orientation}>
		<DescriptionTerm>Name</DescriptionTerm>
		<DescriptionDetails>Wade Cooper</DescriptionDetails>
		<DescriptionTerm>Email</DescriptionTerm>
		<DescriptionDetails>wade@example.com</DescriptionDetails>
		<DescriptionTerm>Role</DescriptionTerm>
		<DescriptionDetails>Admin</DescriptionDetails>
	</DescriptionList>
)

function measure(variant: Variant, density: DensityLevel) {
	const horizontal = getSlot(
		renderUI(<DensityProvider density={density}>{list(variant, 'horizontal')}</DensityProvider>)
			.container,
		'dl',
	)

	const vertical = getSlot(
		renderUI(<DensityProvider density={density}>{list(variant, 'vertical')}</DensityProvider>)
			.container,
		'dl',
	)

	// The pitch is from the second row to the third, so the first row does not count.
	const [, second, third] = horizontal.querySelectorAll('dt')

	const term = getComputedStyle(present(second, 'the second term'))

	const px = (value: string) => Number.parseFloat(value)

	return {
		text: px(term.fontSize),
		pitch:
			present(third, 'the third term').getBoundingClientRect().top -
			present(second, 'the second term').getBoundingClientRect().top,
		padding: px(term.paddingTop),
		termGap: px(getComputedStyle(present(vertical.querySelectorAll('dt')[1], 'a term')).paddingTop),
		detailsGap: px(getComputedStyle(present(vertical.querySelector('dd'), 'a cell')).paddingTop),
	}
}

describe('DescriptionList density', () => {
	it.each(variants.flatMap((variant) => levels.map((density) => [variant, density] as const)))(
		'sizes the text and the rows of a %s list at the step of a %s provider',
		(variant, density) => {
			expect(measure(variant, density)).toEqual(EXPECTED[variant][density])
		},
	)

	// The gap of the parent is the only space above and below a list, so a list
	// in a stack has the same space as its siblings.
	it.each(
		variants.flatMap((variant) =>
			(['horizontal', 'vertical'] as const).map((orientation) => [variant, orientation] as const),
		),
	)('pads no outer edge of a %s %s list', (variant, orientation) => {
		const dl = getSlot(renderUI(list(variant, orientation)).container, 'dl')

		const box = dl.getBoundingClientRect()

		const cells = [...dl.children]

		// The cells on the top and the bottom edge: a row of two cells in a
		// horizontal list, and one cell in a vertical list.
		const padding = (edge: 'top' | 'bottom') =>
			cells
				.filter((cell) => cell.getBoundingClientRect()[edge] === box[edge])
				.map((cell) => getComputedStyle(cell).getPropertyValue(`padding-${edge}`))

		const count = orientation === 'horizontal' ? 2 : 1

		expect({ top: padding('top'), bottom: padding('bottom') }).toEqual({
			top: Array(count).fill('0px'),
			bottom: Array(count).fill('0px'),
		})
	})

	// A list can be horizontal at the base and vertical from `sm`. There, the
	// details of each pair take the gap under their term, not the pair padding.
	it('pads the details of each pair alike in a list that turns vertical at `sm`', () => {
		const dl = getSlot(
			renderUI(
				<DescriptionList orientation={{ initial: 'horizontal', sm: 'vertical' }}>
					<DescriptionTerm>Name</DescriptionTerm>
					<DescriptionDetails>Wade Cooper</DescriptionDetails>
					<DescriptionTerm>Email</DescriptionTerm>
					<DescriptionDetails>wade@example.com</DescriptionDetails>
				</DescriptionList>,
			).container,
			'dl',
		)

		const details = [...dl.querySelectorAll('dd')].map((cell) => getComputedStyle(cell).paddingTop)

		expect(details).toEqual([details[0], details[0]])

		expect(details[0]).not.toBe('0px')
	})
	// The details of a later horizontal pair take the pair padding. A vertical
	// term pads no bottom, and only a new term draws a divider.
	it.each(variants)('pads each cell of a later %s pair in each orientation', (variant) => {
		const cells = (orientation: 'horizontal' | 'vertical') => {
			const dl = getSlot(renderUI(list(variant, orientation)).container, 'dl')

			return {
				terms: [...dl.querySelectorAll('dt')].map((cell) => getComputedStyle(cell)),
				details: [...dl.querySelectorAll('dd')].map((cell) => getComputedStyle(cell)),
			}
		}

		const horizontal = cells('horizontal')

		const vertical = cells('vertical')

		expect({
			horizontal: horizontal.details[1]?.paddingTop,
			verticalTerm: vertical.terms[0]?.paddingBottom,
			verticalRule: vertical.details[1]?.borderTopWidth,
		}).toEqual({
			// A separated term pads its top with the pair padding, and a plain pair has none.
			horizontal: variant === 'separated' ? horizontal.terms[1]?.paddingTop : '0px',
			verticalTerm: '0px',
			verticalRule: '0px',
		})
	})
})
