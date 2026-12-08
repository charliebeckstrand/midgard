import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { renderUI, screen, waitFor } from '../helpers'

/**
 * Real-browser check that a grid's collapsible rows animate in both directions.
 * A collapsed row rests in `<Activity mode="hidden">` at `display: none`, and a
 * transition needs a rendered style to run from, so a wake that lifted the rest
 * and opened the reveal in one commit used to snap open and animate only closed.
 * `useGridRevealHold` splits that wake in two, which no jsdom test can see: the
 * reveal is a CSS transition on `grid-template-rows`, and jsdom runs none.
 *
 * `transitionrun` is the probe rather than the computed track size, since it
 * fires when the browser creates the transition and does not depend on when the
 * assertion samples the tween.
 *
 * `reduced-motion/grid-reveal-transition.test.tsx` holds the rows for a reader
 * who asks for reduced motion.
 */
describe('grid reveal transition (real browser)', () => {
	type Person = { id: number; name: string; role: string }

	const people: Person[] = [
		{ id: 1, name: 'Wade', role: 'Developer' },
		{ id: 2, name: 'Arlene', role: 'Designer' },
	]

	const getKey = (row: Person) => row.id

	/** Collects the properties whose transitions start under `root`; they bubble. */
	function watchTransitions(root: HTMLElement): string[] {
		const runs: string[] = []

		root.addEventListener('transitionrun', (event) => {
			runs.push((event as TransitionEvent).propertyName)
		})

		return runs
	}

	/** The reveal tween, told apart from the expander chevron's `transform`. */
	const REVEAL = 'grid-template-rows'

	it('animates a detail panel open and closed', async () => {
		const user = userEvent.setup()

		const columns: GridColumn<Person>[] = [
			{ id: 'expand', expander: true },
			{ id: 'name', title: 'Name', cell: (row) => row.name },
		]

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				expandable={{ render: (row) => <div style={{ height: 80 }}>Detail for {row.name}</div> }}
			/>,
		)

		const runs = watchTransitions(container)

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: false }))

		await waitFor(() => expect(runs).toContain(REVEAL))

		// Let the open move off the closed track. A close in the frame that the open
		// starts in finds the track still closed, so the browser runs no close.
		const track = container.querySelector<HTMLElement>('[data-detail-row] td > div')

		if (!track) throw new Error('detail track did not render')

		await waitFor(() =>
			expect(Number.parseFloat(getComputedStyle(track).gridTemplateRows)).toBeGreaterThan(0),
		)

		runs.length = 0

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: true }))

		await waitFor(() => expect(runs).toContain(REVEAL))
	})

	it('animates a group open and closed', async () => {
		const user = userEvent.setup()

		const columns: GridColumn<Person>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
			{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
		]

		const { container } = renderUI(
			<Grid columns={columns} rows={people} getKey={getKey} groupBy={{ value: 'role' }} />,
		)

		const toggle = screen.getAllByRole('button', { name: /\(\d+\)$/, expanded: true })[0]

		if (!toggle) throw new Error('group toggle did not render')

		const leaf = screen.getByText('Wade').closest('tr')

		if (!leaf) throw new Error('group leaf row did not render')

		const runs = watchTransitions(container)

		await user.click(toggle)

		await waitFor(() => expect(runs).toContain(REVEAL))

		// Groups open by default, so only the reopen exercises the wake, and only
		// once the collapse has landed and the leaf rests at `display: none`.
		await waitFor(() => expect(getComputedStyle(leaf).display).toBe('none'))

		runs.length = 0

		await user.click(toggle)

		await waitFor(() => expect(runs).toContain(REVEAL))
	})

	// An ancestor's `display: none` cancels the collapse, and no transition runs
	// when it shows again, because the track is already closed. The cancel must
	// rest the row, or it stays live until its next toggle.
	it('rests a detail panel whose collapse an ancestor interrupts', async () => {
		const user = userEvent.setup()

		const columns: GridColumn<Person>[] = [
			{ id: 'expand', expander: true },
			{ id: 'name', title: 'Name', cell: (row) => row.name },
		]

		const { container } = renderUI(
			<div data-testid="host">
				<Grid
					columns={columns}
					rows={people}
					getKey={getKey}
					expandable={{
						defaultValue: new Set([1]),
						render: (row) => <div style={{ height: 80 }}>Detail for {row.name}</div>,
					}}
				/>
			</div>,
		)

		const host = screen.getByTestId('host')

		const panel = container.querySelector<HTMLElement>('tr[data-detail-row="1"]')

		if (!panel) throw new Error('detail row did not render')

		const runs = watchTransitions(container)

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: true }))

		await waitFor(() => expect(runs).toContain(REVEAL))

		host.style.display = 'none'

		// A style read applies the hide, which cancels the collapse in flight.
		getComputedStyle(panel).display

		host.style.display = ''

		await waitFor(() => expect(getComputedStyle(panel).display).toBe('none'))
	})

	// A collapse that reverses the open in flight cancels the open and starts the
	// collapse at once. That cancel is not a landing: the row stays on screen
	// until the collapse sends its `transitionend`.
	it('keeps a detail panel on screen while its collapse reverses an open', async () => {
		const user = userEvent.setup()

		const columns: GridColumn<Person>[] = [
			{ id: 'expand', expander: true },
			{ id: 'name', title: 'Name', cell: (row) => row.name },
		]

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				expandable={{ render: (row) => <div style={{ height: 80 }}>Detail for {row.name}</div> }}
			/>,
		)

		const landings: string[] = []

		for (const type of ['transitioncancel', 'transitionend']) {
			container.addEventListener(type, (event) => {
				if ((event as TransitionEvent).propertyName === REVEAL) landings.push(type)
			})
		}

		const opening = new Promise<Animation>((resolve) => {
			container.addEventListener('transitionrun', (event) => {
				if ((event as TransitionEvent).propertyName !== REVEAL) return

				const [open] = (event.target as Element).getAnimations()

				if (open) resolve(open)
			})
		})

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: false }))

		// Seek the open to its middle, so the collapse reverses a tween in flight
		// whatever the speed of the run.
		const open = await opening

		open.currentTime = Number(open.effect?.getComputedTiming().duration) / 2

		const panel = container.querySelector<HTMLElement>('tr[data-detail-row="1"]')

		if (!panel) throw new Error('detail row did not render')

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: true }))

		// The hide comes from the rest, so it shows which event rested the row.
		await waitFor(() => expect(getComputedStyle(panel).display).toBe('none'))

		expect(landings).toEqual(['transitioncancel', 'transitionend'])
	})
})
