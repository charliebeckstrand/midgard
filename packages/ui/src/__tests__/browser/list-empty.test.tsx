import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { Field, Label } from '../../components/fieldset'
import { Input } from '../../components/input'
import { List, ListItem } from '../../components/list'
import { Flex } from '../../structure/flex'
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
			{above}
			{list}
			<button type="button" data-slot="button">
				Add
			</button>
		</Field>
	)

	const label = <Label as="span">Places</Label>

	const labelRow = (
		<Flex>
			{label}
			<button type="button">Help</button>
		</Flex>
	)

	const height = () => screen.getByTestId('field').getBoundingClientRect().height

	it.each([
		['a label', 'read-only', label, undefined],
		['a label', 'reorderable', label, () => {}],
		['a label row', 'read-only', labelRow, undefined],
	])('adds no gap under %s of a Field when %s', (_label, _kind, above, onReorder) => {
		const { rerender } = renderUI(field(above, null))

		const without = height()

		rerender(
			field(
				above,
				<List items={[] as string[]} getKey={(item) => item} onReorder={onReorder}>
					{(item) => <ListItem>{item}</ListItem>}
				</List>,
			),
		)

		expect(height()).toBe(without)
	})

	// The gap of the control goes to the list, which takes no box.
	it('keeps the gap under a control of a Field', () => {
		const input = (
			<>
				{label}
				<Input aria-label="Search" />
			</>
		)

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

// A reorderable list puts the hidden live region of its drag between the list
// and the button, so the button is not the next sibling of the list.
describe('List with items (real browser)', () => {
	it('gives the gap of a control to the button under it in a Field', () => {
		const gap = (above: ReactNode, name: string) => {
			const { unmount } = renderUI(
				<Field>
					<Label as="span">Places</Label>
					{above}
					<button type="button" data-slot="button">
						Add
					</button>
				</Field>,
			)

			const { top } = screen.getByRole('button', { name: 'Add' }).getBoundingClientRect()

			const { bottom } = screen.getByTestId(name).getBoundingClientRect()

			unmount()

			return top - bottom
		}

		const list = (
			<List data-testid="list" items={['a']} getKey={(item) => item} onReorder={() => {}}>
				{(item) => <ListItem>{item}</ListItem>}
			</List>
		)

		const control = <div data-testid="control" data-slot="control" className="h-10" />

		expect(gap(list, 'list')).toBe(gap(control, 'control'))
	})
})
