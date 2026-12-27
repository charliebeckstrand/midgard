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
import { AppearanceFocusField, AppearanceProvider } from '../../../providers/appearance'
import { allBySlot, getSlot, noop, present, renderUI, screen, setupUser } from '../../helpers'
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
	const [iconRow, ...swatchRows] = rows

	const { label, middle, gap } = edges(present(iconRow, 'the icon row'))

	expect(gap).toBeGreaterThan(0)

	expect(swatchRows).toHaveLength(2)

	for (const row of swatchRows) {
		expect(edges(row)).toMatchObject({ label, middle })
	}
}

describe.each(densitySteps)('the label after a swatch and after an icon at %s', (step) => {
	it('starts at one edge in an option', () => {
		holdRoot(step)

		renderUI(
			<div>
				{marks.map((mark) => (
					<Option key={mark.key} selected={false} onSelect={noop}>
						{mark}
						<OptionLabel>Portland</OptionLabel>
					</Option>
				))}
			</div>,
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

		const rows = allBySlot(document.body, 'command-palette-item')

		expectOneEdge(rows)

		// The chrome of a palette row is fixed, so its gap is 8 px at each step.
		expect(edges(present(rows[0], 'the icon row')).gap).toBe(8)
	})
})

it('gives a line swatch no margin, because its width is not the width of a box', () => {
	renderUI(
		<Option selected={false} onSelect={noop}>
			<Swatch shape="line" color="blue" />
			<OptionLabel>Portland</OptionLabel>
		</Option>,
	)

	expect(getComputedStyle(getSlot(document.body, 'swatch')).marginInlineStart).toBe('0px')
})

describe('the Focus picker', () => {
	// The dot of "Aurora" is inside a wrapper, which takes the swatch slot.
	it('starts each name at one edge', async () => {
		renderUI(
			<AppearanceProvider>
				<AppearanceFocusField />
			</AppearanceProvider>,
		)

		await setupUser().click(screen.getByRole('combobox', { name: 'Focus' }))

		const rows = await screen.findAllByRole('option')

		expect(rows.map((row) => row.textContent)).toContain('Aurora')

		const [first] = rows

		const { label, gap } = edges(present(first, 'the first row'))

		expect(gap).toBeGreaterThan(0)

		for (const row of rows) expect(edges(row).label).toBe(label)
	})
})
