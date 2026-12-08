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
 * divider, and a `plain` pair after the first pads only its top.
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
})
