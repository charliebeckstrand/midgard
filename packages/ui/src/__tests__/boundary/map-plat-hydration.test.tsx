import { useDeferredValue } from 'react'
import { expect, it, vi } from 'vitest'
import { attach, bySlot, getSlot, tableRows } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'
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

	expect(onRecoverableError).not.toHaveBeenCalled()

	expect(getSlot(container, 'map-plot')).toBe(plot)

	expect(tableRows(container)).toEqual(['Alpha', 'Beta', 'Gamma'])
})
