import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { Field, Label } from '../../components/fieldset'
import { Input } from '../../components/input'
import { List, ListItem } from '../../components/list'
import { Stack } from '../../structure/stack'
import { renderUI, screen } from '../helpers'

/**
 * The box of an empty list (real layout). An empty list has no height, but its
 * parent still adds a gap for it. jsdom lays out nothing, so only a real browser
 * shows the gap.
 */
describe('List with no items (real browser)', () => {
	it.each(['vertical', 'horizontal'] as const)(
		'adds no gap to its parent when %s',
		(orientation) => {
			renderUI(
				<Stack gap="lg" data-testid="stack">
					<List items={[] as string[]} getKey={(item) => item} orientation={orientation}>
						{(item) => <ListItem>{item}</ListItem>}
					</List>
					<button type="button">Add</button>
				</Stack>,
			)

			const button = screen.getByRole('button', { name: 'Add' })

			expect(screen.getByTestId('stack').getBoundingClientRect().height).toBe(
				button.getBoundingClientRect().height,
			)
		},
	)

	/** A Field with an empty list between `above` and a button. */
	const field = (above: ReactNode, list: ReactNode) => (
		<Field data-testid="field">
			<Label as="span">Places</Label>
			{above}
			{list}
			<button type="button" data-slot="button">
				Add
			</button>
		</Field>
	)

	const height = () => screen.getByTestId('field').getBoundingClientRect().height

	it.each([
		['read-only', undefined],
		['reorderable', () => {}],
	])('adds no gap under the label of a Field when %s', (_, onReorder) => {
		const { rerender } = renderUI(field(null, null))

		const without = height()

		rerender(
			field(
				null,
				<List items={[] as string[]} getKey={(item) => item} onReorder={onReorder}>
					{(item) => <ListItem>{item}</ListItem>}
				</List>,
			),
		)

		expect(height()).toBe(without)
	})

	// The gap of the control goes to the list, which takes no box.
	it('keeps the gap under a control of a Field', () => {
		const input = <Input aria-label="Search" />

		const { rerender } = renderUI(field(input, null))

		const without = height()

		rerender(
			field(
				input,
				<List items={[] as string[]} getKey={(item) => item}>
					{(item) => <ListItem>{item}</ListItem>}
				</List>,
			),
		)

		expect(height()).toBe(without)
	})
})
