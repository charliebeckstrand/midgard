import type { ReactNode } from 'react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { ColorPicker } from '../../../components/color'
import { Combobox, ComboboxLabel, ComboboxOption } from '../../../components/combobox'
import { DatePicker } from '../../../components/date-picker'
import { Listbox } from '../../../components/listbox'
import { ListboxOption } from '../../../components/listbox/listbox-option'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../components/tooltip'
import type { ChatPromptSource } from '../../../modules/chat'
import { ChatPrompt } from '../../../modules/chat'
import { getSlot, noop, renderUI, screen, waitFor } from '../../helpers'

/**
 * Each dismissable floating surface sends the overlay signal when it opens, and
 * an open tooltip closes on it. These surfaces run on `useFloatingUi`, not on
 * `useFloatingDisclosure`. The test opens each one from the keyboard while the
 * mouse stays on the trigger of a tooltip, so only the signal closes it.
 *
 * It runs in a real browser, because the tooltip opens on a real hover. The
 * test finds the tooltip in the DOM, not by its role. A modal picker hides the
 * rest of the page from assistive technology, and a role query then misses
 * the open tooltip.
 */

const datasets: ChatPromptSource = {
	trigger: '@',
	target: 'dataset',
	label: 'Datasets',
	search: () => [{ key: 'late', label: 'Late stops', selector: { dataset: 'late' } }],
}

function Harness({ children }: { children: ReactNode }) {
	return (
		<div className="flex gap-4 p-10">
			{children}
			<Tooltip delay={0}>
				<TooltipTrigger>
					<Button>Help</Button>
				</TooltipTrigger>
				<TooltipContent>Show the help</TooltipContent>
			</Tooltip>
		</div>
	)
}

function Composer() {
	const [value, setValue] = useState('')

	return <ChatPrompt value={value} onValueChange={setValue} sources={[datasets]} onSubmit={noop} />
}

const tooltip = () => document.querySelector('[role="tooltip"]')

/** Hovers the tooltip trigger, moves the focus to the picker, and presses `key`. */
async function openFromKeyboard(key: string, panel: () => unknown) {
	await userEvent.hover(screen.getByRole('button', { name: 'Help' }))

	await screen.findByRole('tooltip')

	await userEvent.keyboard('{Tab}')

	await userEvent.keyboard(key)

	await waitFor(panel)

	await waitFor(() => expect(tooltip()).toBeNull())
}

describe('a picker that opens closes a tooltip (real browser)', () => {
	it('closes on a Listbox that opens', async () => {
		renderUI(
			<Harness>
				<Listbox aria-label="Fruit">
					<ListboxOption value="apple">Apple</ListboxOption>
				</Listbox>
			</Harness>,
		)

		await openFromKeyboard('{ArrowDown}', () => screen.getByRole('listbox'))
	})

	it('closes on a Combobox that opens', async () => {
		renderUI(
			<Harness>
				<Combobox<string> aria-label="Fruit" displayValue={(value) => value}>
					<ComboboxOption value="apple">
						<ComboboxLabel>Apple</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
			</Harness>,
		)

		await openFromKeyboard('{ArrowDown}', () => screen.getByRole('listbox'))
	})

	it('closes on a DatePicker that opens', async () => {
		renderUI(
			<Harness>
				<DatePicker aria-label="Due date" />
			</Harness>,
		)

		await openFromKeyboard('{Enter}', () => screen.getByRole('dialog'))
	})

	it('closes on a ColorPicker that opens', async () => {
		renderUI(
			<Harness>
				<ColorPicker defaultValue="#3b82f6" />
			</Harness>,
		)

		await openFromKeyboard('{Enter}', () => getSlot(document.body, 'color-picker-content'))
	})

	it('closes on the picker of a ChatPrompt that opens', async () => {
		renderUI(
			<Harness>
				<Composer />
			</Harness>,
		)

		await openFromKeyboard('@', () => screen.getByRole('listbox', { name: 'Datasets' }))
	})
})
