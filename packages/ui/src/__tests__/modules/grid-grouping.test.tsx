import '../setup/grid-modules'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { k } from '../../recipes/kata/grid'
import { bySlot, renderUI, screen, setupUser, within } from '../helpers'
import { stubRunningTransitions } from '../helpers/running-transitions'

/**
 * Row grouping (`groupBy` + a grouped column): the engine's grouped/expanded row
 * models draw a group-header row (value + count) above each run of leaf rows.
 * Groups start expanded (or collapsed via `defaultExpanded`), each header toggles
 * its rows, and selection still tracks the flat leaf set. Grouping stands the
 * cursor / pagination / virtualization down, tested elsewhere by their absence.
 */
describe('Grid row grouping', () => {
	type Person = { id: number; name: string; role: string }

	const people: Person[] = [
		{ id: 1, name: 'Wade', role: 'Developer' },
		{ id: 2, name: 'Arlene', role: 'Designer' },
		{ id: 3, name: 'Devon', role: 'Manager' },
		{ id: 4, name: 'Tom', role: 'Developer' },
		{ id: 5, name: 'Tanya', role: 'Designer' },
	]

	const columns: GridColumn<Person>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
	]

	const getKey = (row: Person) => row.id

	function groupToggles() {
		return screen.getAllByRole('button', { name: /\(\d+\)$/, expanded: false })
	}

	// A leaf row's `<tr>`, found by its cell text: collapsed groups keep their
	// rows mounted (hidden via `aria-hidden`) rather than unmounting them.
	function leafRow(name: string) {
		return screen.getByText(name).closest('tr')
	}

	it('draws a group-header row with a count per distinct value, expanded by default', () => {
		renderUI(<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'role' }} />)

		// One header per distinct role, each carrying its leaf count.
		expect(screen.getByText('Developer (2)')).toBeInTheDocument()

		expect(screen.getByText('Designer (2)')).toBeInTheDocument()

		expect(screen.getByText('Manager (1)')).toBeInTheDocument()

		// Expanded by default, so every leaf row shows.
		for (const name of ['Wade', 'Arlene', 'Devon', 'Tom', 'Tanya']) {
			expect(screen.getByText(name)).toBeInTheDocument()
		}
	})

	// The visible label is in the name, with the count (WCAG 2.5.3), and
	// `aria-expanded` gives the state.
	it('applies rowClassName and isRowLoading to a leaf row, as to a flat row', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role' }}
				rowClassName={(row) => (row.name === 'Wade' ? 'flagged' : undefined)}
				isRowLoading={(row) => row.name === 'Tom'}
			/>,
		)

		expect(leafRow('Wade')).toHaveClass('flagged')

		expect(leafRow('Tom')).toHaveClass('motion-safe:animate-pulse', 'motion-reduce:opacity-50')

		expect(leafRow('Arlene')).not.toHaveClass('flagged', 'motion-safe:animate-pulse')
	})

	it('gives the grip and expander cells of a leaf the class of a flat row', () => {
		renderUI(
			<Grid
				columns={[{ id: 'grip', handle: true }, { id: 'more', expander: true }, ...columns]}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role' }}
			/>,
		)

		const cells = leafRow('Wade')?.querySelectorAll('td')

		expect(cells?.[0]).toHaveClass(...k.row.reorder.cell.split(' '))

		expect(cells?.[1]).toHaveClass(...k.cell.expander.split(' '))
	})

	it('names the group toggle by its visible label, count included', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role', header: ({ value, count }) => `${value}: ${count} people` }}
			/>,
		)

		const developer = people.filter((person) => person.role === 'Developer').length

		expect(
			screen.getByRole('button', { name: `Developer: ${developer} people`, expanded: true }),
		).toBeInTheDocument()
	})

	it('names the default group toggle by its value and its count', () => {
		renderUI(<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'role' }} />)

		const developer = people.filter((person) => person.role === 'Developer').length

		expect(
			screen.getByRole('button', { name: `Developer (${developer})`, expanded: true }),
		).toBeInTheDocument()
	})

	it('collapses a group to hide its leaf rows, and re-expands it', async () => {
		const user = setupUser()

		renderUI(<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'role' }} />)

		// Expanded by default: the Developer rows show and aren't hidden.
		expect(leafRow('Wade')).not.toHaveAttribute('aria-hidden')

		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: true }))

		// The Developer leaves stay mounted but hide (collapsed height + `aria-hidden`);
		// other groups are untouched.
		expect(leafRow('Wade')).toHaveAttribute('aria-hidden', 'true')

		expect(leafRow('Tom')).toHaveAttribute('aria-hidden', 'true')

		expect(leafRow('Arlene')).not.toHaveAttribute('aria-hidden')

		// The header stays (now an expand affordance) and re-opens the group.
		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: false }))

		expect(leafRow('Wade')).not.toHaveAttribute('aria-hidden')
	})

	it('rests a collapsed group\u2019s leaves once the reveal has shrunk', async () => {
		const user = setupUser()

		renderUI(<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'role' }} />)

		const reveal = stubRunningTransitions('grid-template-rows')

		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: true }))

		// Still live through the reveal: `display: none` can't tween the collapse,
		// so hiding on the toggle would snap the rows away instead of shrinking them.
		expect(leafRow('Wade')).toBeVisible()

		await reveal.land()

		// Rested: out of the visible commit, but still mounted with its state.
		expect(leafRow('Wade')).not.toBeVisible()

		expect(leafRow('Wade')).toBeInTheDocument()

		// Re-expanding wakes it in the same pass, with no second landing needed.
		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: false }))

		expect(leafRow('Wade')).toBeVisible()
	})

	it('rests a collapsed group\u2019s leaves at once when no reveal runs', async () => {
		const user = setupUser()

		renderUI(<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'role' }} />)

		// A transition of another property does not hold the rest.
		stubRunningTransitions('color')

		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: true }))

		expect(leafRow('Wade')).not.toBeVisible()

		expect(leafRow('Wade')).toBeInTheDocument()
	})

	it('starts collapsed under defaultExpanded: false', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role', defaultExpanded: false }}
			/>,
		)

		// Headers show; the leaf rows are present but hidden until a group expands.
		expect(screen.getByText('Developer (2)')).toBeInTheDocument()

		expect(leafRow('Wade')).toHaveAttribute('aria-hidden', 'true')

		expect(groupToggles()).toHaveLength(3)
	})

	it('keeps leaf-row selection working under grouping (select-all spans every group)', async () => {
		const user = setupUser()

		function Harness() {
			const [selection, setSelection] = useState<Set<string | number>>(new Set())

			return (
				<Grid
					columns={[{ id: 'select', selectable: true }, ...columns]}
					rows={people}
					getKey={getKey}
					groupBy={{ value: 'role' }}
					selection={{ value: selection, onValueChange: (s) => setSelection(s ?? new Set()) }}
				/>
			)
		}

		renderUI(<Harness />)

		await user.click(screen.getByRole('checkbox', { name: 'Select all rows' }))

		// Every leaf row's checkbox reads checked across all groups.
		const rows = screen.getAllByRole('row')

		const leafCheckboxes = rows.flatMap((row) =>
			within(row).queryAllByRole('checkbox', { name: /Select row/ }),
		)

		expect(leafCheckboxes).toHaveLength(5)

		for (const box of leafCheckboxes) expect(box).toBeChecked()
	})

	it('leaves the grid ungrouped when groupBy names an unknown column', () => {
		renderUI(<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'nope' }} />)

		// No group headers; the rows render flat.
		expect(screen.queryByRole('button', { name: /\(\d+\)$/ })).not.toBeInTheDocument()

		expect(screen.getByText('Wade')).toBeInTheDocument()
	})

	it('counts each leaf once while every group is open', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role' }}
				footer={{ rowTotal: true }}
			/>,
		)

		// An open group's leaves were counted twice: once as leaves of the group,
		// and once as the rows the open group shows.
		expect(bySlot(container, 'grid-footer')).toHaveTextContent('5 rows')

		// A collapse changes which rows show, not how many rows the grid holds.
		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: true }))

		expect(bySlot(container, 'grid-footer')).toHaveTextContent('5 rows')
	})
	it('opens every group of a new grouping after one group of the old grouping closes', async () => {
		const user = setupUser()

		const { rerender } = renderUI(
			<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'role' }} />,
		)

		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: true }))

		rerender(<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'name' }} />)

		// The grid keeps the change from the default, not the open state of each
		// group, so the groups of the new column open as the default says.
		expect(screen.queryAllByRole('button', { name: /\(\d+\)$/, expanded: false })).toHaveLength(0)

		expect(leafRow('Wade')).not.toHaveAttribute('aria-hidden')
	})

	it('opens a group that new rows add after one group closes', async () => {
		const user = setupUser()

		const { rerender } = renderUI(
			<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'role' }} />,
		)

		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: true }))

		const more = [...people, { id: 6, name: 'Jane', role: 'Analyst' }]

		rerender(<Grid columns={columns} rows={more} getKey={getKey} groupBy={{ value: 'role' }} />)

		expect(leafRow('Jane')).not.toHaveAttribute('aria-hidden')

		expect(leafRow('Wade')).toHaveAttribute('aria-hidden', 'true')
	})

	it('closes every group of a new grouping under defaultExpanded: false after one group opens', async () => {
		const user = setupUser()

		const { rerender } = renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role', defaultExpanded: false }}
			/>,
		)

		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: false }))

		rerender(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'name', defaultExpanded: false }}
			/>,
		)

		expect(screen.queryAllByRole('button', { name: /\(\d+\)$/, expanded: true })).toHaveLength(0)
	})

	it('counts and indexes the exposed rows of a plain grouped body under the cursor', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role' }}
				navigable
			/>,
		)

		const table = container.querySelector('table')

		// The header row, three group headers, and five leaves.
		expect(table).toHaveAttribute('aria-rowcount', '9')

		const indices = () =>
			[...container.querySelectorAll('tbody tr')].map((row) => row.getAttribute('aria-rowindex'))

		// Each header, then its leaves, in order after the column header.
		expect(indices()).toEqual(['2', '3', '4', '5', '6', '7', '8', '9'])

		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: true }))

		// The hidden leaves take no place, and the rows below them move up.
		expect(table).toHaveAttribute('aria-rowcount', '7')

		expect(indices()).toEqual(['2', null, null, '3', '4', '5', '6', '7'])
	})

	it('gives each treegrid row its place in its set, and leaves the totals out of the set', () => {
		const { container } = renderUI(
			<Grid
				columns={[
					...columns,
					{
						id: 'id',
						title: 'ID',
						cell: (row) => row.id,
						value: (row) => row.id,
						aggregate: 'sum',
					},
				]}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role' }}
				groupTotalRow
				navigable
			/>,
		)

		const place = (row: Element) =>
			[
				row.getAttribute('aria-level'),
				row.getAttribute('aria-posinset'),
				row.getAttribute('aria-setsize'),
			].join(' ')

		const rows = [...container.querySelectorAll('tbody tr')]

		// Each group: its header, its leaves, then its total.
		expect(rows.map(place)).toEqual([
			'1 1 3',
			'2 1 2',
			'2 2 2',
			'  ',
			'1 2 3',
			'2 1 2',
			'2 2 2',
			'  ',
			'1 3 3',
			'2 1 1',
			'  ',
		])

		expect(container.querySelectorAll('tr[data-total-row="group"]')).toHaveLength(3)
	})
})
