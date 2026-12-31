// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { expect, it, vi } from 'vitest'
import { RegionIcon } from '../components/region-icon'
import { findRegion } from '../elections/regions'

vi.mock('../countries/atlas-loader', async () => {
	const { lazy } = await import('react')

	return {
		ATLAS_LOADERS: {
			us: lazy(() => Promise.reject(new Error('Atlas unavailable'))),
		},
	}
})

it('keeps the region selectable when the outline fails to load', async () => {
	const region = findRegion('us', 'ga')

	if (!region) throw new Error('The registry has no Georgia.')

	const pick = vi.fn()
	const caught = vi.fn()

	const { container } = render(
		h('button', { type: 'button', onClick: pick }, h(RegionIcon, { region }), region.name),
		{ onCaughtError: caught },
	)

	expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument()

	await waitFor(() => expect(caught).toHaveBeenCalled())

	expect(container.querySelector('[aria-busy="true"]')).toBeNull()

	fireEvent.click(screen.getByRole('button', { name: 'Georgia' }))

	expect(pick).toHaveBeenCalledTimes(1)
})
