import { describe, expect, it } from 'vitest'
import {
	DescriptionDetails,
	DescriptionList,
	DescriptionTerm,
} from '../../components/description-list'
import { getSlot, renderUI } from '../helpers'

const url = `https://example.com/${'a'.repeat(200)}`

// A hex id, as a term. A run of one letter can draw past its line in a font
// with a ligature of that letter, such as the `tt` of Carlito, so the id has
// no such run.
const id = '0f'.repeat(40)

/**
 * A term or details with a word that is wider than its column, such as an id or
 * a URL, breaks the word and stays in its column.
 *
 * Rides the real browser because the claim is a layout one: jsdom has no
 * layout.
 */
describe('DescriptionList: a long word (real browser)', () => {
	for (const orientation of ['horizontal', 'vertical'] as const) {
		it(`keeps a long term and long details in their columns (${orientation})`, () => {
			const { container } = renderUI(
				<div style={{ width: 240 }}>
					<DescriptionList orientation={orientation}>
						<DescriptionTerm>{id}</DescriptionTerm>
						<DescriptionDetails>{url}</DescriptionDetails>
					</DescriptionList>
				</div>,
			)

			const list = getSlot(container, 'dl').getBoundingClientRect()

			for (const slot of ['dl-term', 'dl-details']) {
				const content = getSlot(container, slot).firstElementChild as HTMLElement

				const box = content.getBoundingClientRect()

				expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth)

				expect(box.width).toBeGreaterThan(0)

				expect(box.left).toBeGreaterThanOrEqual(list.left)

				expect(box.right).toBeLessThanOrEqual(list.right)
			}
		})
	}
})
