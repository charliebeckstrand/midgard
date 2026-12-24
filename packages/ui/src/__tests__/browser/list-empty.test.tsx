import { describe, expect, it } from 'vitest'
import { Description, Field, Label, Message } from '../../components/fieldset'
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

	const above = {
		label: null,
		description: <Description>In the order of the trip.</Description>,
		control: <Input aria-label="Search" />,
	}

	const below = {
		button: (
			<button type="button" data-slot="button">
				Add
			</button>
		),
		message: <Message>Add a place.</Message>,
	}

	it.each([
		['label', 'button'],
		['label', 'message'],
		['description', 'button'],
		['description', 'message'],
		['control', 'button'],
		['control', 'message'],
	] as const)('adds no gap in a Field between a %s and a %s', (before, after) => {
		const field = (id: string, list: boolean) => (
			<Field data-testid={id}>
				<Label as="span">Places</Label>
				{above[before]}
				{list ? (
					<List items={[] as string[]} getKey={(item) => item}>
						{(item) => <ListItem>{item}</ListItem>}
					</List>
				) : null}
				{below[after]}
			</Field>
		)

		renderUI(
			<>
				{field('with', true)}
				{field('without', false)}
			</>,
		)

		const height = (id: string) => screen.getByTestId(id).getBoundingClientRect().height

		expect(height('with')).toBe(height('without'))
	})
})
