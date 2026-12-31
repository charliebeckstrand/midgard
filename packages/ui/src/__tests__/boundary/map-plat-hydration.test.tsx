import { useDeferredValue } from 'react'
import { expect, it, vi } from 'vitest'
import { MapPlat } from '../../modules/map/map-plat'
import { attach, bySlot, getSlot, renderUI, tableRows } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'
import { FIXTURE_GEOJSON, FIXTURE_ROWS } from '../helpers/map-geography'
import { categoricalPlat } from '../helpers/map-plat'
import '../setup/lazy-modules'

vi.mock('react', async (importActual) => {
	const react = await importActual<typeof import('react')>()

	return { ...react, useDeferredValue: vi.fn(react.useDeferredValue) }
})

it('keeps the server plot when React skips the initial deferred value during hydration', () => {
	const plat = categoricalPlat()

	const container = attach(serverMarkup(plat))

	const plot = getSlot(container, 'map-plot')

	expect(bySlot(container, 'map-table')).toBeNull()

	// A deferred render can use the current value on the first client pass.
	vi.mocked(useDeferredValue).mockImplementation((value) => value)

	const { onRecoverableError } = hydrate(container, plat)

	vi.mocked(useDeferredValue).mockReset()

	expect(onRecoverableError).not.toHaveBeenCalled()

	expect(getSlot(container, 'map-plot')).toBe(plot)

	expect(tableRows(container)).toEqual(['Alpha', 'Beta', 'Gamma'])
})

it('commits the plot before the table on a client mount', () => {
	const commits: string[][] = []

	const { container } = renderUI(
		<MapPlat
			aria-label="Zones"
			geography={FIXTURE_GEOJSON}
			data={FIXTURE_ROWS}
			regionKey="state"
			categoryKey="zone"
			width={400}
			ref={(node) => {
				if (node) commits.push(tableRows(node))
			}}
		/>,
	)

	expect(commits[0]).toEqual([])

	expect(tableRows(container)).toEqual(['Alpha', 'Beta', 'Gamma'])
})
