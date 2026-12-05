import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	CommandPalette,
	CommandPaletteGroup,
	CommandPaletteHeading,
	CommandPaletteItem,
} from '../../../components/command-palette'
import { noop, renderUI, screen, waitFor } from '../../helpers'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame of the cursor mark: whether it travels, and whether its row takes the pointer. */
type Sample = { traveling: boolean; hit: boolean }

const COMMANDS = ['New file', 'New folder', 'Open file', 'Save']

/**
 * The cursor mark of a command palette travels under the rows of a group. A
 * group is a block between the listbox and its rows, so the row of a mark that
 * travels must stay over that block in the hit test. Then a click on the row
 * selects it also before the mark settles.
 */
describe('CommandPalette cursor mark (real browser)', () => {
	it('keeps the roved row under the pointer while its mark travels', async () => {
		renderUI(
			<CommandPalette open onOpenChange={noop}>
				<CommandPaletteGroup>
					<CommandPaletteHeading>Files</CommandPaletteHeading>
					{COMMANDS.map((command) => (
						<CommandPaletteItem key={command}>{command}</CommandPaletteItem>
					))}
				</CommandPaletteGroup>
			</CommandPalette>,
		)

		// The viewport of the suite is narrow, so the palette docks and slides in.
		// The input takes the focus when the slide ends.
		await waitFor(() => expect(screen.getByRole('combobox')).toHaveFocus())

		await userEvent.keyboard('{ArrowDown}')

		const next = screen.getByRole('option', { name: COMMANDS[1] })

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const marker = next.querySelector<HTMLElement>('[data-slot="mark"]')

				const box = next.getBoundingClientRect()

				const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)

				samples.push({
					traveling: marker?.dataset.traveling !== undefined,
					hit: top?.closest('[role="option"]') === next,
				})

				return samples
			},
			(read) => read.some(({ traveling }) => traveling) && read.at(-1)?.traveling === false,
			{ during: () => userEvent.keyboard('{ArrowDown}') },
		)

		const traveling = samples.filter(({ traveling }) => traveling)

		expect(traveling.length).toBeGreaterThan(1)

		expect(traveling.every(({ hit }) => hit)).toBe(true)
	})
})
