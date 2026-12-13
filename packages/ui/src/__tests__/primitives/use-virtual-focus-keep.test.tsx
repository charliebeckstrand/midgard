import { describe, expect, it } from 'vitest'
import { readRowIndex } from '../../primitives/virtual/use-virtual-focus-keep'
import { present, renderUI } from '../helpers'

/** A list whose rows sit in groups, and whose second row holds a nested list. */
function renderList() {
	const { container } = renderUI(
		<div data-testid="list">
			<div>
				<span data-index={0}>Name</span>
				<ol>
					<li data-index={1}>
						<a href="#one">One</a>
						<ol>
							<li data-index={0}>
								<a href="#nested">Nested</a>
							</li>
						</ol>
					</li>
				</ol>
			</div>
		</div>,
	)

	const list = present(container.querySelector('[data-testid="list"]'), 'the list')

	const link = (href: string) => present(container.querySelector(`a[href="${href}"]`), href)

	return { list, link }
}

describe('readRowIndex', () => {
	it('reads the row of a list whose rows sit in groups', () => {
		const { list, link } = renderList()

		expect(readRowIndex(link('#one'), list)).toBe(1)
	})

	it('reads the row of this list, not the row of a nested list', () => {
		const { list, link } = renderList()

		expect(readRowIndex(link('#nested'), list)).toBe(1)
	})

	it('reads no row for an element of the list outside each row', () => {
		const { list } = renderList()

		expect(readRowIndex(present(list.firstElementChild, 'the group'), list)).toBeNull()
	})
})
