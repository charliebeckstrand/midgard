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
 * The term column of a horizontal DescriptionList takes the width of its
 * longest term and the gutter, to at most 12rem. Before, it took a fixed
 * `min(50%, 14rem)`, so short terms left a wide gap before their details.
 */

// The wide layout of a horizontal list starts at the `sm` breakpoint.
beforeAll(() => page.viewport(1024, 768))

const GUTTER = 24

const CAP = 192

function termColumn(terms: string[]) {
	const list = getSlot(
		renderUI(
			<DescriptionList orientation="horizontal">
				{terms.flatMap((term) => [
					<DescriptionTerm key={`${term}-term`}>{term}</DescriptionTerm>,
					<DescriptionDetails key={`${term}-details`}>Value</DescriptionDetails>,
				])}
			</DescriptionList>,
		).container,
		'dl',
	)

	// The text, not the content box: the content box stretches to the column.
	const widths = [...list.querySelectorAll('dt')].map((term) => {
		const text = document.createTreeWalker(term, NodeFilter.SHOW_TEXT).nextNode()

		if (!text) throw new Error('expected a text')

		const range = document.createRange()

		range.selectNodeContents(text)

		return range.getBoundingClientRect().width
	})

	return {
		column: present(list.querySelector('dt'), 'a term').getBoundingClientRect().width,
		longest: Math.max(...widths),
	}
}

describe('DescriptionList term column', () => {
	it('fits the longest term and the gutter', () => {
		const { column, longest } = termColumn(['Role', 'Permissions', 'Home page'])

		expect(column).toBeNear(longest + GUTTER, PIXEL)
	})

	it('stops at 12rem for a long term', () => {
		const { column } = termColumn([
			'Role',
			'The permissions that the role grants in each workspace',
		])

		expect(column).toBe(CAP)
	})
})
