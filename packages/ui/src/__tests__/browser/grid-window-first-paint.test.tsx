import { hydrateRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { act, attach, frames, getSlot, unmountAtCleanup } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'

type Row = { id: number; name: string; team: string }

const rows: Row[] = Array.from({ length: 120 }, (_, at) => ({
	id: at,
	name: `Name ${at}`,
	team: `Team ${at % 4}`,
}))

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', cell: (row) => row.name },
	{ id: 'team', title: 'Team', cell: (row) => row.team },
]

const STEPS = ['xs', 'sm', 'md', 'lg', 'xl'] as const

/** The windowed bodies: flat, client-grouped, and master-detail with an expander. */
const BODIES: Record<string, Partial<GridProps<Row>>> = {
	flat: {},
	grouped: { groupBy: { value: 'team' } },
	detail: {
		columns: [{ id: 'expand', expander: true }, ...columns],
		expandable: { render: (row) => row.name },
	},
}

/** A windowed grid of rows of one line, at a density step. */
function region(body: string, step: string, look: Partial<GridProps<Row>>) {
	return (
		<div data-density={step}>
			<Grid
				tableProps={{ 'aria-label': 'Names' }}
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				virtualize
				maxHeight="320px"
				{...look}
				{...BODIES[body]}
			/>
		</div>
	)
}

/**
 * Until a row measures, a windowed grid counts each row outside the window at
 * the height that CSS gives a row of one line, or a row with an expander. The
 * server paint thus has the scroll height that the grid has after hydration,
 * at each density step.
 */
describe('Grid window first paint (real browser)', () => {
	describe.each(Object.keys(BODIES))('%s', (body) => {
		describe.each([
			['plain', {}],
			['condensed', { condensed: true }],
			['outline', { outline: true }],
		] as const)('%s', (_, look) => {
			it.each(STEPS)('keeps the scroll height through hydration at %s', async (step) => {
				const container = attach(serverMarkup(region(body, step, look)))

				const scroller = getSlot(container, 'grid-scroll')

				const before = scroller.scrollHeight

				const error = vi.spyOn(console, 'error')

				act(() => {
					unmountAtCleanup(hydrateRoot(container, region(body, step, look)))
				})

				// The rows measure, and the window gives its spacers in pixels.
				await frames()

				expect(error).not.toHaveBeenCalled()

				expect(getSlot(container, 'grid-scroll').scrollHeight).toBeNear(before, 1)
			})
		})
	})
})
