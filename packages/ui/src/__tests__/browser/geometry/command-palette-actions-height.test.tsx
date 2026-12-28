import { Globe, Library } from 'lucide-react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { CommandPalette } from '../../../components/command-palette'
import { Icon } from '../../../components/icon'
import { Segment, SegmentControl, SegmentItem } from '../../../components/segment'
import { DensityProvider, densityLevels } from '../../../providers/density'
import { getSlot, noop, renderUI } from '../../helpers'

/**
 * Command palette actions height (real layout). A Segment beside the search
 * field is as high as the field at each density. jsdom lays nothing out, so only
 * a real browser can compare the heights.
 */
describe.each([
	['a phone', 390],
	['a wide page', 1024],
])('Command palette actions height on %s (real browser)', (_name, width) => {
	beforeAll(() => page.viewport(width, 844))

	it.each(densityLevels)('keeps a Segment as high as the field at $value density', ({ value }) => {
		renderUI(
			<DensityProvider density={value}>
				<CommandPalette
					open
					onOpenChange={noop}
					actions={
						<Segment defaultValue="all">
							<SegmentControl aria-label="Search in">
								<SegmentItem value="all" aria-label="All">
									<Icon icon={<Globe />} />
								</SegmentItem>
								<SegmentItem value="mine" aria-label="Mine">
									<Icon icon={<Library />} />
								</SegmentItem>
							</SegmentControl>
						</Segment>
					}
				>
					{null}
				</CommandPalette>
			</DensityProvider>,
		)

		const height = (slot: string) => getSlot(document.body, slot).getBoundingClientRect().height

		expect(height('tab-list')).toBe(height('control-frame'))
	})
})
