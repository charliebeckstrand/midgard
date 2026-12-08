import '../setup/grid-modules'
import { act } from '@testing-library/react'
import { use } from 'react'
import { describe, expect, it } from 'vitest'
import { writeRootDensity } from '../../core/density/steps'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { GridOverlayDensityContext } from '../../modules/grid/grid-region'
import { attach } from '../helpers/attach'
import { hydrate, serverMarkup } from '../helpers/hydrate'

// The overlay context holds the density scope around the grid, which comes
// from the markup. A stored step on the root applies after hydration, and it
// must not change the context, or each boundary under the grid hydrates at the
// sync lane.

describe('GridOverlayDensityContext at hydration', () => {
	it('keeps its value when the stored root step applies', async () => {
		type Row = { id: number }

		const seen: (string | null)[] = []

		function Probe() {
			seen.push(use(GridOverlayDensityContext))

			return null
		}

		const columns: GridColumn<Row>[] = [{ id: 'probe', title: 'Probe', cell: () => <Probe /> }]

		const tree = <Grid columns={columns} rows={[{ id: 1 }]} getKey={(row) => row.id} />

		const markup = serverMarkup(tree)

		writeRootDensity(document.documentElement, 'lg')

		seen.length = 0

		const { onRecoverableError } = hydrate(attach(markup), tree)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(new Set(seen)).toEqual(new Set([null]))

		await act(async () => writeRootDensity(document.documentElement, 'md'))
	})
})
