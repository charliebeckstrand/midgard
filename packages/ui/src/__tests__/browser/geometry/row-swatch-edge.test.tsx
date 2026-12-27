import { MapPin } from 'lucide-react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import {
	CommandPalette,
	CommandPaletteItem,
	CommandPaletteLabel,
} from '../../../components/command-palette'
import { Icon } from '../../../components/icon'
import { Menu, MenuContent, MenuItem, MenuLabel } from '../../../components/menu'
import { Swatch } from '../../../components/swatch'
import { densitySteps } from '../../../core/density'
import { Option } from '../../../primitives/option/option'
import { OptionLabel } from '../../../primitives/option/option-text'
import { allBySlot, noop, present, renderUI, screen } from '../../helpers'
import { holdRoot } from '../helpers/root-state'

/**
 * The start edge of the label of a row (real layout). A swatch in a row takes
 * the box of an icon, so a label after a swatch starts where a label after an
 * icon starts, and the swatch has the middle of the icon. jsdom lays nothing
 * out, so only a real browser can compare the edges.
 */
beforeAll(() => page.viewport(1280, 800))

const marks = [
	<Icon key="icon" icon={MapPin} />,
	<Swatch key="square" color="blue" />,
	<Swatch key="circle" shape="circle" color="blue" />,
]

/** The space from the start of the row to the label, and to the middle of the mark. */
function edges(row: Element) {
	const start = row.getBoundingClientRect().left

	const mark = present(row.querySelector('[data-slot=icon],[data-slot=swatch]'), 'the mark')

	const box = mark.getBoundingClientRect()

	const label = present(mark.nextElementSibling, 'the label')

	return {
		label: label.getBoundingClientRect().left - start,
		middle: box.left + box.width / 2 - start,
		gap: label.getBoundingClientRect().left - box.right,
	}
}

function expectOneEdge(rows: Element[]) {
	const [icon, ...swatches] = rows.map(edges)

	const { label, middle, gap } = present(icon, 'the icon row')

	expect(gap).toBeGreaterThan(0)

	expect(swatches).toHaveLength(2)

	for (const swatch of swatches) {
		expect(swatch.label).toBe(label)

		expect(swatch.middle).toBe(middle)
	}
}

describe.each(densitySteps)('the label after a swatch and after an icon at %s', (step) => {
	it('starts at one edge in an option', () => {
		holdRoot(step)

		renderUI(
			marks.map((mark) => (
				<Option key={mark.key} selected={false} onSelect={noop}>
					{mark}
					<OptionLabel>Portland</OptionLabel>
				</Option>
			)),
		)

		expectOneEdge(screen.getAllByRole('option'))
	})

	it('starts at one edge in a menu item', async () => {
		holdRoot(step)

		renderUI(
			<Menu defaultOpen>
				<MenuContent aria-label="Places">
					{marks.map((mark) => (
						<MenuItem key={mark.key}>
							{mark}
							<MenuLabel>Portland</MenuLabel>
						</MenuItem>
					))}
				</MenuContent>
			</Menu>,
		)

		expectOneEdge(await screen.findAllByRole('menuitem'))
	})

	it('starts at one edge in a command palette item', () => {
		holdRoot(step)

		renderUI(
			<CommandPalette open onOpenChange={noop}>
				{marks.map((mark) => (
					<CommandPaletteItem key={mark.key}>
						{mark}
						<CommandPaletteLabel>Portland</CommandPaletteLabel>
					</CommandPaletteItem>
				))}
			</CommandPalette>,
		)

		expectOneEdge(allBySlot(document.body, 'command-palette-item'))
	})
})
