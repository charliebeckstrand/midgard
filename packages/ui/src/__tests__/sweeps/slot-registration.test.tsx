import type { ReactElement, ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { describe, expect, it } from 'vitest'
import { CommandPaletteGroup, CommandPaletteHeading } from '../../components/command-palette'
import { Confirm } from '../../components/confirm'
import { useControl } from '../../components/control/context'
import { Dialog, DialogDescription, DialogPanel, DialogTitle } from '../../components/dialog'
import { Description, Field, Label, Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import { PasswordStrength } from '../../components/password-strength'
import { act, getSlot, renderUI, screen } from '../helpers'

type Case = {
	name: string
	/** The element that refers to the slot. */
	owner: () => Element
	/** The part that registers. */
	slot: () => Element
	relation: 'toBeLabelledBy' | 'toBeDescribedBy'
	/** The tree, with the part or without it. */
	tree: (part: boolean, id?: string) => ReactElement
	/** Whether the part takes the `id` of `tree`. */
	takesId?: boolean
}

/** Shows the `aria-labelledby` that a popup of the field takes from its Label. */
function Popup() {
	return <section data-testid="popup" aria-labelledby={useControl()?.labelledBy} />
}

const dialog = (part: ReactNode) => (
	<Dialog open onOpenChange={() => {}}>
		<DialogPanel>{part}</DialogPanel>
	</Dialog>
)

const field = (part: ReactNode) => (
	<Field>
		<Input />
		<Popup />
		{part}
	</Field>
)

const CASES: Case[] = [
	{
		name: 'Label',
		owner: () => screen.getByTestId('popup'),
		slot: () => getSlot(document.body, 'label'),
		relation: 'toBeLabelledBy',
		takesId: true,
		tree: (part, id) => field(part && <Label id={id}>Name</Label>),
	},
	{
		name: 'Description',
		owner: () => screen.getByRole('textbox'),
		slot: () => getSlot(document.body, 'description'),
		relation: 'toBeDescribedBy',
		takesId: true,
		tree: (part, id) => field(part && <Description id={id}>Your full name.</Description>),
	},
	{
		name: 'Message',
		owner: () => screen.getByRole('textbox'),
		slot: () => getSlot(document.body, 'message'),
		relation: 'toBeDescribedBy',
		takesId: true,
		tree: (part, id) => field(part && <Message id={id}>Enter a name.</Message>),
	},
	{
		name: 'PasswordStrength',
		owner: () => screen.getByRole('textbox'),
		slot: () => screen.getByRole('list'),
		relation: 'toBeDescribedBy',
		tree: (part) => field(<PasswordStrength value="" checklist={part} />),
	},
	{
		name: 'DialogTitle',
		owner: () => screen.getByRole('dialog'),
		slot: () => getSlot(document.body, 'dialog-title'),
		relation: 'toBeLabelledBy',
		takesId: true,
		tree: (part, id) => dialog(part && <DialogTitle id={id}>Delete</DialogTitle>),
	},
	{
		name: 'DialogDescription',
		owner: () => screen.getByRole('dialog'),
		slot: () => getSlot(document.body, 'dialog-description'),
		relation: 'toBeDescribedBy',
		takesId: true,
		tree: (part, id) => dialog(part && <DialogDescription id={id}>It is final.</DialogDescription>),
	},
	{
		name: 'the body of Confirm',
		owner: () => screen.getByRole('alertdialog'),
		slot: () => getSlot(document.body, 'confirm-body'),
		relation: 'toBeDescribedBy',
		tree: (part) => (
			<Confirm open onOpenChange={() => {}} onConfirm={() => {}}>
				{part && 'It is final.'}
			</Confirm>
		),
	},
	{
		name: 'CommandPaletteHeading',
		owner: () => screen.getByRole('group'),
		slot: () => getSlot(document.body, 'command-palette-heading'),
		relation: 'toBeLabelledBy',
		takesId: true,
		tree: (part, id) => (
			<CommandPaletteGroup>
				{part && <CommandPaletteHeading id={id}>Pages</CommandPaletteHeading>}
			</CommandPaletteGroup>
		),
	},
]

/**
 * A part that registers its id for an ARIA reference does so in a layout
 * effect. A caller can then flush a render and move the focus at once, as a
 * refused submit does, and the reference is there.
 */
describe('a part with an ARIA reference', () => {
	it.for(CASES)('$name is in the ARIA reference at the end of its flush', (testCase) => {
		const { owner, slot, relation, tree } = testCase

		const { rerender } = renderUI(tree(false))

		act(() => {
			flushSync(() => rerender(tree(true)))

			// Before `act` ends, because its end also runs the updates of a passive effect.
			expect(owner())[relation](slot())
		})
	})

	it.for(CASES)('$name leaves the ARIA reference when it unmounts', (testCase) => {
		const { owner, slot, relation, tree } = testCase

		const { rerender } = renderUI(tree(true))

		expect(owner())[relation](slot())

		rerender(tree(false))

		expect(owner()).not.toHaveAttribute(
			relation === 'toBeLabelledBy' ? 'aria-labelledby' : 'aria-describedby',
		)
	})

	it.for(CASES.filter(({ takesId }) => takesId))(
		'$name keeps the ARIA reference when its id changes',
		(testCase) => {
			const { owner, slot, relation, tree } = testCase

			const { rerender } = renderUI(tree(true, 'first'))

			rerender(tree(true, 'second'))

			expect(slot()).toHaveAttribute('id', 'second')

			expect(owner())[relation](slot())
		},
	)
})
