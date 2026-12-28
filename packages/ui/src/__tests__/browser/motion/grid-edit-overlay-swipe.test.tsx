import { useState } from 'react'
import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridCellRefusal, GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../../utilities/media-query'
import { deferred, getSlot, renderUI, screen, stubMatchMedia, waitFor } from '../../helpers'
import { makeFinger } from '../helpers/finger'
import { sampleMotionFrames, waitForOverlayRest } from '../helpers/motion-frame'

type Row = { id: number; name: string }

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
]

const rows: Row[] = [{ id: 1, name: 'Alice' }]

function PhoneGrid({ onCommit }: { onCommit: () => Promise<GridCellRefusal[]> }) {
	const [editing, setEditing] = useState<Set<string | number>>(new Set([1]))

	return (
		<Grid
			columns={columns}
			rows={rows}
			getKey={(row) => row.id}
			editable={{ rows: editing, onRowsChange: setEditing, onCommit }}
		/>
	)
}

/** The distance in px that the finger pulls the drawer down. */
const PULL = 52

function flick(target: Element) {
	const finger = makeFinger(target)

	finger('touchstart', 50, 100, 0)

	finger('touchmove', 50, 112, 10)

	finger('touchmove', 50, 132, 26)

	finger('touchmove', 50, 100 + PULL, 42)

	finger('touchend', 50, 100 + PULL, 44)
}

/**
 * The drawer that a phone edits a row in. Real animations are necessary, because the
 * drawer must not leave the screen and come back.
 */
it('springs back from a flick while a save runs, and closes on one after it', async () => {
	stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

	const commit = deferred<GridCellRefusal[]>()

	renderUI(<PhoneGrid onCommit={() => commit.promise} />)

	const panel = getSlot(document, 'drawer')

	await waitForOverlayRest(panel)

	const rest = panel.getBoundingClientRect().top

	const title = getSlot(document, 'drawer-title')

	await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'x')

	await userEvent.click(screen.getByRole('button', { name: /Save/ }))

	flick(title)

	const tops: number[] = []

	await sampleMotionFrames(
		() => {
			tops.push(panel.getBoundingClientRect().top - rest)

			return panel.getAnimations().length === 0
		},
		(done) => done,
	)

	// A flick at this speed goes on for some px before it turns back.
	expect(Math.max(...tops)).toBeLessThan(2 * PULL)

	expect(tops.at(-1)).toBeCloseTo(0, 0)

	commit.resolve([{ rowKey: 1, columnId: 'name', error: 'Enter a different name.' }])

	await screen.findByText('Enter a different name.')

	flick(title)

	await waitFor(() => expect(document.querySelector('[data-slot="drawer"]')).toBeNull())
})
