import { ScanBarcode } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { CommandPalette } from '../../../components/command-palette'
import { Icon } from '../../../components/icon'
import { IconButton } from '../../../components/icon-button'
import { DensityProvider, densityLevels } from '../../../providers/density'
import { getSlot, noop, present, renderUI } from '../../helpers'

/**
 * The gap between the loading indicator and the `suffix` of the search field.
 * The indicator takes the place of the clear button, so it has the gap of the X.
 * jsdom lays nothing out, so only a real browser can compare the gaps.
 */
describe.each([
	['a button', <IconButton key="scan" aria-label="Scan" icon={<ScanBarcode />} />],
	['an icon', <Icon key="scan" icon={<ScanBarcode />} />],
])('Command palette loading gap before %s (real browser)', (_name, suffix) => {
	it.each(densityLevels)('is the gap of the clear icon at $value density', ({ value }) => {
		const palette = (loading: boolean) => (
			<DensityProvider density={value}>
				<CommandPalette
					open
					onOpenChange={noop}
					query="blue"
					onQueryChange={noop}
					clearable
					loading={loading && { variant: 'ripple' }}
					suffix={suffix}
				>
					{null}
				</CommandPalette>
			</DensityProvider>
		)

		// The rings of the ripple grow inside the SVG, so its box holds still.
		const gap = () => {
			const [first, second] = getSlot(document.body, 'suffix').querySelectorAll('svg')

			return (
				present(second, 'second svg').getBoundingClientRect().left -
				present(first, 'first svg').getBoundingClientRect().right
			)
		}

		const { rerender } = renderUI(palette(false))

		const clear = gap()

		rerender(palette(true))

		getSlot(document.body, 'loading-ripple')

		expect(gap()).toBe(clear)
	})
})
