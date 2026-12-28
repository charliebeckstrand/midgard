import { MapPin } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import {
	CommandPalette,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteNote,
} from '../../../components/command-palette'
import { Icon } from '../../../components/icon'
import { getSlot, noop, present, renderUI } from '../../helpers'

/** The size of a row, and the space from its start to its icon and to its label. */
function measure(row: Element) {
	const box = row.getBoundingClientRect()

	const icon = present(row.querySelector('[data-slot=icon]'), 'the icon').getBoundingClientRect()

	const label = getSlot(row, 'command-palette-label')

	return {
		width: box.width,
		height: box.height,
		icon: icon.left - box.left,
		iconSize: icon.width,
		label: label.getBoundingClientRect().left - box.left,
		font: getComputedStyle(label).font,
	}
}

/**
 * The row of a note (real layout). A note is not a command, but it lines up
 * with the commands around it. jsdom lays nothing out, so only a real browser
 * can compare the rows.
 */
describe('Command palette note row (real browser)', () => {
	it('has the box and the text of a command, and does not dim', () => {
		const content = (
			<>
				<Icon icon={MapPin} />
				<CommandPaletteLabel>Portland</CommandPaletteLabel>
			</>
		)

		renderUI(
			<CommandPalette open onOpenChange={noop}>
				<CommandPaletteItem>{content}</CommandPaletteItem>
				<CommandPaletteNote>{content}</CommandPaletteNote>
			</CommandPalette>,
		)

		const note = getSlot(document.body, 'command-palette-note')

		expect(measure(note)).toEqual(measure(getSlot(document.body, 'command-palette-item')))

		expect(getComputedStyle(note).opacity).toBe('1')
	})
})
