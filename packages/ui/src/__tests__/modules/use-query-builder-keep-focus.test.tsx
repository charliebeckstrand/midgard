import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { useQueryBuilderKeepFocus } from '../../modules/query/query-builder/use-query-builder-keep-focus'
import { renderUI, screen, waitFor } from '../helpers'

/**
 * A builder whose root group mounts again with `swap`, as the tree of a builder
 * mounts again in the board of the drag. With `drop`, the node `b` leaves alone.
 */
function Builder({ swap, drop = false }: { swap: boolean; drop?: boolean }) {
	const [builder, setBuilder] = useState<HTMLElement | null>(null)

	useQueryBuilderKeepFocus(builder)

	const nodes = ['a', 'b']
		.filter((id) => !(drop && id === 'b'))
		.map((id) => (
			<div key={id} data-slot="query-sortable" data-node-id={id}>
				<button type="button">Reorder {id}</button>
			</div>
		))

	return (
		<>
			<fieldset ref={setBuilder}>
				<div key={swap ? 'board' : 'static'} data-slot="query-group">
					<button type="button">Add rule</button>
					{nodes}
				</div>
			</fieldset>
			<button type="button">Outside</button>
		</>
	)
}

describe('useQueryBuilderKeepFocus', () => {
	// The keep sees the removal in a mutation observer, after the commit.
	it('gives the focus to the same control when the root group mounts again', async () => {
		const { rerender } = renderUI(<Builder swap={false} />)

		const before = screen.getByRole('button', { name: 'Reorder b' })

		before.focus()

		rerender(<Builder swap />)

		const next = screen.getByRole('button', { name: 'Reorder b' })

		expect(next).not.toBe(before)

		await waitFor(() => expect(document.activeElement).toBe(next))
	})

	it('gives no focus to the place of a node that leaves alone', async () => {
		const { rerender } = renderUI(<Builder swap={false} />)

		screen.getByRole('button', { name: 'Reorder b' }).focus()

		rerender(<Builder swap={false} drop />)

		// The observer runs after the commit.
		await Promise.resolve()

		// The grip of b is the first child of its node, and the first child of the
		// root group is a control too, at the same path.
		expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Add rule' }))
	})
})
