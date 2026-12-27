import { act, fireEvent, screen } from '@testing-library/react'
import { vi } from 'vitest'
// The first press on the filter of a column starts the load of its sheet, and the
// query builder is the heavy part of that load. The import loads it at collection
// (CONVENTIONS §10.14).
import 'ui/modules/query'

/**
 * Opens the sheet of the region filter, and waits until the sheet is on screen.
 *
 * @remarks
 * The wait ends when the load of the sheet ends, so it has no time limit of its
 * own. It is in `act`, because React otherwise shows the sheet 300 ms or more
 * after the press.
 */
export async function openRegionFilter() {
	await act(async () => {
		fireEvent.click(screen.getByRole('button', { name: 'Filter Region' }))

		await vi.dynamicImportSettled()
	})
}
