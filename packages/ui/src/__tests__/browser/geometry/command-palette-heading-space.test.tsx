import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import {
	CommandPalette,
	CommandPaletteDescription,
	CommandPaletteGroup,
	CommandPaletteHeading,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteText,
} from '../../../components/command-palette'
import { DensityProvider, densityLevels } from '../../../providers/density'
import { allBySlot, getSlot, noop, present, renderUI } from '../../helpers'

/**
 * Command palette heading space (real layout). The text of each group heading
 * must have the same space above it as below it. The first heading sits below
 * the search input, across the slot gap of the panel. A later heading sits below
 * the last row of the group before it. The slot gap follows the density, and the
 * padding of a row follows the width of the page. jsdom lays nothing out, so only a real
 * browser can compare the spaces.
 */
describe.each([
	['a phone', 390],
	['a wide page', 1024],
])('Command palette heading space on %s (real browser)', (_name, width) => {
	beforeAll(() => page.viewport(width, 844))

	function row(label: string, description: string) {
		return (
			<CommandPaletteItem>
				<CommandPaletteText>
					<CommandPaletteLabel>{label}</CommandPaletteLabel>
					<CommandPaletteDescription>{description}</CommandPaletteDescription>
				</CommandPaletteText>
			</CommandPaletteItem>
		)
	}

	const contentTop = (el: Element) =>
		el.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(el).paddingTop)

	const contentBottom = (el: Element) =>
		el.getBoundingClientRect().bottom - Number.parseFloat(getComputedStyle(el).paddingBottom)

	it.each(densityLevels)(
		'puts the same space above and below the text of each group heading at $value density',
		({ value }) => {
			renderUI(
				<DensityProvider density={value}>
					<CommandPalette open onOpenChange={noop}>
						<CommandPaletteGroup>
							<CommandPaletteHeading>Places</CommandPaletteHeading>
							{row("Stella's Ice Cream", 'Sherwood, Oregon')}
						</CommandPaletteGroup>
						<CommandPaletteGroup>
							<CommandPaletteHeading>Go to</CommandPaletteHeading>
							{row('Taiwan', 'Country')}
							{row('Texas', 'US state')}
						</CommandPaletteGroup>
					</CommandPalette>
				</DensityProvider>,
			)

			const input = getSlot(document.body, 'command-palette-input')

			const titles = allBySlot(document.body, 'command-palette-heading')

			expect(titles).toHaveLength(2)

			const first = present(titles[0], 'the first heading')

			const second = present(titles[1], 'the second heading')

			const rows = allBySlot(document.body, 'command-palette-item')

			const inputBottom = input.getBoundingClientRect().bottom

			const space = contentTop(first) - inputBottom

			expect(space).toBeGreaterThan(0)

			expect(contentTop(present(rows[0], 'the first row')) - contentBottom(first)).toBe(space)

			expect(contentTop(second) - contentBottom(present(rows[0], 'the first row'))).toBe(space)

			expect(contentTop(present(rows[1], 'the second row')) - contentBottom(second)).toBe(space)
		},
	)
})
