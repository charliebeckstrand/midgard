import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { renderUI, screen } from '../../helpers'
import { categoricalPlat } from '../../helpers/map-plat'
import { readDim } from '../helpers/drawer-swipe'
import { sampleMotionFrames } from '../helpers/motion-frame'

/**
 * A pick that opens a panel selects the region in the commit of the open. The
 * dim of the page then fades in from clear. A ring that painted in that commit
 * showed at full contrast for a frame, and then the dim covered it. The ring must
 * wait for the dim.
 *
 * Real animations are necessary: the double of the other projects takes no time.
 */

/** A map, and a button that picks a region and opens a dialog over the map. */
function PickProbe() {
	const [picked, setPicked] = useState<string | null>(null)

	return (
		<>
			<button type="button" onClick={() => setPicked('B')}>
				Pick
			</button>

			{categoricalPlat({ selectedRegions: picked === null ? [] : [picked] })}

			<Dialog open={picked !== null} onOpenChange={() => setPicked(null)}>
				<DialogPanel aria-label="Region">panel</DialogPanel>
			</Dialog>
		</>
	)
}

/** The ring and the dim of the map on one frame. */
type Sample = { ring: boolean; dim: number }

const read = (): Sample => {
	const dimmed = document.querySelector('[data-page-dim]')

	return {
		ring: document.querySelector('[data-slot="map-region-selected"]') !== null,
		dim: dimmed ? readDim(dimmed) : 0,
	}
}

describe('Map selection under an opening overlay', () => {
	it('rings the pick only once the dim is whole', async () => {
		renderUI(<PickProbe />)

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const sample = read()

				samples.push(sample)

				return sample
			},
			(sample) => sample.ring,
			{ during: () => userEvent.click(screen.getByRole('button', { name: 'Pick' })) },
		)

		// The dim came in over frames, so the test saw the frames before its arrival.
		expect(samples.some(({ dim }) => dim > 0 && dim < 0.5)).toBe(true)

		// No frame showed the ring under a dim that was not whole.
		expect(samples.filter(({ ring }) => ring).every(({ dim }) => dim === 0.5)).toBe(true)
	})
})
