import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import {
	DescriptionDetails,
	DescriptionList,
	DescriptionTerm,
} from '../../../components/description-list'
import { getSlot, present, renderUI } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A horizontal DescriptionList aligns a term to the first baseline of its
 * details, also when the details hold a padded chip that is taller than a
 * line. The cells stretch to their row, so the divider on the top edge of each
 * cell stays straight. Before, the list aligned the cells themselves to the
 * baseline, so a chip moved the term cell down from the top of its row.
 */

// The wide layout of a horizontal list starts at the `sm` breakpoint.
beforeAll(() => page.viewport(1024, 768))

// The bottom of the first text in an element: the same font puts it on the same line as its baseline.
function textBottom(el: Element) {
	const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()

	if (!text) throw new Error('expected a text')

	const range = document.createRange()

	range.selectNodeContents(text)

	return range.getBoundingClientRect().bottom
}

describe('DescriptionList baseline', () => {
	it.each(['separated', 'plain'] as const)(
		'aligns a term to a chip in the details of a %s list and keeps the cells at the top of the row',
		(variant) => {
			const list = getSlot(
				renderUI(
					<DescriptionList variant={variant} orientation="horizontal">
						<DescriptionTerm>Name</DescriptionTerm>
						<DescriptionDetails>Wade Cooper</DescriptionDetails>
						<DescriptionTerm>Role</DescriptionTerm>
						<DescriptionDetails>
							<span data-testid="chip" className="inline-flex px-2 py-2">
								Admin
							</span>
						</DescriptionDetails>
					</DescriptionList>,
				).container,
				'dl',
			)

			const term = present(list.querySelectorAll('dt')[1], 'the second term')

			const details = present(list.querySelectorAll('dd')[1], 'the second details')

			const chip = present(details.querySelector('[data-testid=chip]'), 'the chip')

			expect(term.getBoundingClientRect().top).toBe(details.getBoundingClientRect().top)

			expect(textBottom(term)).toBeNear(textBottom(chip), PIXEL)

			expect(getComputedStyle(term).borderTopWidth).toBe(getComputedStyle(details).borderTopWidth)
		},
	)

	it('keeps the children of a raw details cell in one flow', () => {
		const list = getSlot(
			renderUI(
				<DescriptionList orientation="horizontal">
					<dt>Name</dt>
					<dd>
						Wade <strong>Cooper</strong>
					</dd>
				</DescriptionList>,
			).container,
			'dl',
		)

		const details = present(list.querySelector('dd'), 'the details')

		const strong = present(details.querySelector('strong'), 'the strong text')

		expect(strong.getBoundingClientRect().left).toBeGreaterThan(
			details.getBoundingClientRect().left,
		)
	})
})
