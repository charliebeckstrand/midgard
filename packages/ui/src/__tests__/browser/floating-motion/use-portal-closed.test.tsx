import type { ReactElement, ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CreditCardInputExpiry } from '../../../components/credit-card-input'
import { DateInput } from '../../../components/date-input'
import { Dialog, DialogClose, DialogPanel } from '../../../components/dialog'
import { Drawer, DrawerClose, DrawerPanel } from '../../../components/drawer'
import { Field, Message } from '../../../components/fieldset'
import { Input } from '../../../components/input'
import {
	PasswordConfirm,
	PasswordConfirmNew,
	PasswordConfirmRepeat,
} from '../../../components/password-confirm'
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '../../../components/popover'
import { Sheet, SheetClose, SheetPanel } from '../../../components/sheet'
import { Form, useFormActions } from '../../../modules/form'
import { act, fireEvent, getSlot, renderUI, screen } from '../../helpers'

/**
 * A panel that closes blurs its focused field, and the content stays on screen
 * for the exit. Real Motion is necessary, because the instant mock removes the
 * panel in the commit that closes it.
 *
 * The closes go through `fireEvent`, which commits in the same task, so the
 * checks run inside the exit.
 */

const ISSUE = 'Enter a name.'

const form = (
	<Form defaultValues={{ name: '' }} validate={{ name: () => ISSUE }}>
		<Field name="name">
			<Input aria-label="Field" />
			<Message />
		</Field>
		<Input aria-label="Other" />
	</Form>
)

const close = <button type="button">Cancel</button>

const PANELS: [string, (children: ReactNode) => ReactElement][] = [
	[
		'Dialog',
		(children) => (
			<Dialog defaultOpen>
				<DialogPanel aria-label="Panel">
					{children}
					<DialogClose>{close}</DialogClose>
				</DialogPanel>
			</Dialog>
		),
	],
	[
		'Sheet',
		(children) => (
			<Sheet defaultOpen>
				<SheetPanel aria-label="Panel">
					{children}
					<SheetClose>{close}</SheetClose>
				</SheetPanel>
			</Sheet>
		),
	],
	[
		'Drawer',
		(children) => (
			<Drawer defaultOpen>
				<DrawerPanel aria-label="Panel">
					{children}
					<DrawerClose>{close}</DrawerClose>
				</DrawerPanel>
			</Drawer>
		),
	],
	[
		'Popover',
		(children) => (
			<Popover defaultOpen>
				<PopoverTrigger>
					<button type="button">Open</button>
				</PopoverTrigger>
				<PopoverContent aria-label="Panel">
					{children}
					<PopoverClose>{close}</PopoverClose>
				</PopoverContent>
			</Popover>
		),
	],
]

/** The field, which is still on screen in the exit. */
const field = () => screen.getByLabelText('Field')

describe.each(PANELS)('usePortalClosed in a %s (real engine, real Motion)', (_, panel) => {
	it.each<[string, () => void]>([
		['a close button', () => fireEvent.click(screen.getByText('Cancel'))],
		['Escape', () => fireEvent.keyDown(field(), { key: 'Escape' })],
	])('shows no issue of a Form while %s closes it', (_, leave) => {
		renderUI(panel(form))

		act(() => field().focus())

		leave()

		// The close took the focus, and the panel plays its exit.
		expect(field()).not.toHaveFocus()

		expect(field()).not.toBeInvalid()

		expect(screen.queryByText(ISSUE)).toBeNull()
	})

	it('shows the issue when the reader leaves the field', () => {
		renderUI(panel(form))

		act(() => field().focus())

		act(() => screen.getByLabelText('Other').focus())

		expect(field()).toBeInvalid()

		expect(screen.getByText(ISSUE)).toBeInTheDocument()
	})
})

describe('usePortalClosed in a control with a message of its own (real engine, real Motion)', () => {
	const CONTROLS: [string, string, ReactNode][] = [
		['DateInput', '05/0', <DateInput key="f" aria-label="Field" />],
		[
			'PasswordConfirm',
			'secre',
			<PasswordConfirm key="f" warning="The passwords differ.">
				<PasswordConfirmNew aria-label="New" defaultValue="secret" />
				<PasswordConfirmRepeat aria-label="Field" />
			</PasswordConfirm>,
		],
	]

	it.each(CONTROLS)('shows no message of a %s while its Dialog closes', (_, text, control) => {
		renderUI(
			<Dialog defaultOpen>
				<DialogPanel aria-label="Panel">{control}</DialogPanel>
			</Dialog>,
		)

		act(() => field().focus())

		fireEvent.change(field(), { target: { value: text } })

		fireEvent.keyDown(field(), { key: 'Escape' })

		expect(field()).not.toHaveFocus()

		expect(field()).not.toBeInvalid()
	})

	it('keeps the refusal of half a date for a reopen during the exit', async () => {
		const onSubmit = vi.fn()

		const view = (open: boolean) => (
			<Dialog open={open}>
				<DialogPanel aria-label="Panel">
					<Form defaultValues={{ day: undefined }} onSubmit={onSubmit}>
						<DateInput name="day" aria-label="Field" />
					</Form>
				</DialogPanel>
			</Dialog>
		)

		const { rerender } = renderUI(view(true))

		act(() => field().focus())

		fireEvent.change(field(), { target: { value: '05/0' } })

		rerender(view(false))

		expect(field()).not.toBeInvalid()

		rerender(view(true))

		expect(field()).toBeInvalid()

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('keeps a message that shows before the close', () => {
		renderUI(
			<Dialog defaultOpen>
				<DialogPanel aria-label="Panel">
					<DateInput aria-label="Field" />
				</DialogPanel>
			</Dialog>,
		)

		act(() => field().focus())

		fireEvent.change(field(), { target: { value: '05/0' } })

		act(() => field().blur())

		act(() => field().focus())

		fireEvent.keyDown(field(), { key: 'Escape' })

		expect(field()).not.toHaveFocus()

		expect(field()).toBeInvalid()
	})

	it('keeps the message of a reopen when the panel closes again', () => {
		const view = (open: boolean) => (
			<Dialog open={open}>
				<DialogPanel aria-label="Panel">
					<DateInput aria-label="Field" />
				</DialogPanel>
			</Dialog>
		)

		const { rerender } = renderUI(view(true))

		act(() => field().focus())

		fireEvent.change(field(), { target: { value: '05/0' } })

		rerender(view(false))

		rerender(view(true))

		rerender(view(false))

		expect(field()).toBeInvalid()
	})

	it('drops the hidden verdict of an expiry that a reset clears during the exit', () => {
		let reset = () => {}

		function Reset() {
			reset = useFormActions().reset

			return null
		}

		const view = (open: boolean) => (
			<Dialog open={open}>
				<DialogPanel aria-label="Panel">
					<Form defaultValues={{ expiry: '' }}>
						<CreditCardInputExpiry name="expiry" aria-label="Field" />
						<Reset />
					</Form>
				</DialogPanel>
			</Dialog>
		)

		const { rerender } = renderUI(view(true))

		act(() => field().focus())

		fireEvent.change(field(), { target: { value: '12/' } })

		rerender(view(false))

		act(() => reset())

		rerender(view(true))

		expect(field()).toHaveValue('')

		expect(field()).not.toBeInvalid()
	})
})
