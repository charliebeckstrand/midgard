import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { CommandPalette, CommandPaletteClose } from '../../../components/command-palette'
import {
	Dialog,
	DialogClose,
	DialogFooter,
	DialogHeader,
	DialogPanel,
} from '../../../components/dialog'
import { Drawer, DrawerPanel } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '../../../components/popover'
import { Sheet, SheetPanel } from '../../../components/sheet'
import { act, renderUI, screen, waitFor } from '../../helpers'

/**
 * A press on a control that closes a surface, with the real mouse.
 *
 * The default action of a `mousedown` moves the focus: to a pressed button,
 * or to the root of the overlay (`tabIndex` -1) for a press on the backdrop,
 * which cannot take the focus. A focused field thus lost its ring while the
 * button was down, before the click closed the surface. The rule: a press on a
 * close control keeps the focus where it is until the close.
 */

const BACKDROP = '[data-slot="overlay-backdrop"]'

/** Each surface, and each of its close controls, as a selector. */
type Case = {
	name: string
	selector: string
	at?: { x: number; y: number }
	render: (onOpenChange: (open: boolean) => void) => ReactElement
}

const field = <Input aria-label="Name" />

const BACKDROP_CASE: Case = {
	name: 'Dialog backdrop',
	selector: BACKDROP,
	at: { x: 0.02, y: 0.02 },
	render: (onOpenChange) => (
		<Dialog open onOpenChange={onOpenChange}>
			<DialogPanel aria-label="Edit">{field}</DialogPanel>
		</Dialog>
	),
}

const CASES: Case[] = [
	BACKDROP_CASE,
	{
		name: 'Dialog Close button',
		selector: '[data-slot="dialog-close"]',
		render: (onOpenChange) => (
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel aria-label="Edit">{field}</DialogPanel>
			</Dialog>
		),
	},
	{
		name: 'Dialog header X',
		selector: '[data-slot="dialog-close"]',
		render: (onOpenChange) => (
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel aria-label="Edit" footer={false}>
					<DialogHeader closable>Edit</DialogHeader>
					{field}
				</DialogPanel>
			</Dialog>
		),
	},
	{
		name: 'DialogClose with a custom child',
		selector: '[data-testid="cancel"]',
		render: (onOpenChange) => (
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel aria-label="Edit">
					{field}
					<DialogFooter>
						<DialogClose>
							<button type="button" data-testid="cancel">
								Cancel
							</button>
						</DialogClose>
					</DialogFooter>
				</DialogPanel>
			</Dialog>
		),
	},
	{
		name: 'DialogClose with a link that holds an icon',
		selector: '[data-testid="all"] svg',
		render: (onOpenChange) => (
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel aria-label="Edit">
					{field}
					<DialogFooter>
						<DialogClose>
							<a href="#all" data-testid="all">
								<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
									<rect width="16" height="16" />
								</svg>
								View all
							</a>
						</DialogClose>
					</DialogFooter>
				</DialogPanel>
			</Dialog>
		),
	},
	{
		name: 'Sheet Close button',
		selector: '[data-slot="sheet-close"]',
		render: (onOpenChange) => (
			<Sheet open onOpenChange={onOpenChange}>
				<SheetPanel aria-label="Edit">{field}</SheetPanel>
			</Sheet>
		),
	},
	{
		name: 'Drawer Close button',
		selector: '[data-slot="drawer-close"]',
		render: (onOpenChange) => (
			<Drawer open onOpenChange={onOpenChange}>
				<DrawerPanel aria-label="Edit">{field}</DrawerPanel>
			</Drawer>
		),
	},
	{
		name: 'CommandPalette X',
		selector: '[data-slot="command-palette-dismiss"]',
		render: (onOpenChange) => (
			<CommandPalette open onOpenChange={onOpenChange}>
				{null}
			</CommandPalette>
		),
	},
	{
		name: 'CommandPaletteClose',
		selector: '[data-slot="command-palette-close"]',
		render: (onOpenChange) => (
			<CommandPalette open onOpenChange={onOpenChange} footer={<CommandPaletteClose />}>
				{null}
			</CommandPalette>
		),
	},
	{
		name: 'PopoverClose',
		selector: '[data-slot="popover-close"]',
		render: (onOpenChange) => (
			<Popover open onOpenChange={onOpenChange}>
				<PopoverTrigger>Open</PopoverTrigger>
				<PopoverContent>
					{field}
					<PopoverClose />
				</PopoverContent>
			</Popover>
		),
	},
]

/** Renders the case and focuses its field: the Name field, or the search field of a palette. */
async function renderCase(render: Case['render']) {
	const onOpenChange = vi.fn()

	renderUI(render(onOpenChange))

	const target = await waitFor(
		() => screen.queryByRole('textbox', { name: 'Name' }) ?? screen.getByRole('combobox'),
	)

	act(() => {
		target.focus()
	})

	return { onOpenChange, target }
}

describe('a press on a close control', () => {
	it.each(CASES)(
		'$name keeps the focus on the field until the click closes',
		async ({ selector, at, render }) => {
			const { onOpenChange, target } = await renderCase(render)

			expect(document.activeElement).toBe(target)

			await commands.pressPointer(selector, at)

			expect(document.activeElement).toBe(target)

			expect(onOpenChange).not.toHaveBeenCalled()

			await commands.releasePointer()

			expect(onOpenChange).toHaveBeenCalledWith(false)
		},
	)

	it('keeps the focus on the field after a press that moves off the backdrop', async () => {
		const { onOpenChange, target } = await renderCase(BACKDROP_CASE.render)

		await commands.pressPointer(BACKDROP, { x: 0.02, y: 0.02 })

		await commands.releasePointer('[aria-label="Name"]')

		expect(document.activeElement).toBe(target)

		expect(onOpenChange).not.toHaveBeenCalled()
	})
})
