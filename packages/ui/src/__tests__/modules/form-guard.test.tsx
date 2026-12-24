import { act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Activity } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { DateInput } from '../../components/date-input'
import { Dialog, DialogClose, DialogPanel, DialogTitle } from '../../components/dialog'
import { Input } from '../../components/input'
import type { FormProps } from '../../modules/form'
import { Form, FormGuard, useFormActions } from '../../modules/form'
import { UIProvider } from '../../providers/ui'
import { deferred, fireEvent, getSlot, renderUI, screen, waitFor } from '../helpers'

type Values = { name: string }

const TITLE = 'Discard unsaved changes?'

function GuardedForm({ children, ...props }: Partial<FormProps<Values>>) {
	return (
		<Form<Values> defaultValues={{ name: '' }} {...props}>
			<FormGuard />
			<Input name="name" aria-label="Name" />
			{children}
		</Form>
	)
}

const render = (ui: ReactNode) => renderUI(<UIProvider>{ui}</UIProvider>)

const edit = (value = 'Cafe') =>
	fireEvent.change(screen.getByLabelText('Name'), { target: { value } })

const answer = async (name: string) =>
	act(async () => {
		fireEvent.click(await screen.findByRole('button', { name }))
	})

function renderDialog(props: Partial<FormProps<Values>> = {}) {
	const onOpenChange = vi.fn()

	render(
		<Dialog open onOpenChange={onOpenChange}>
			<DialogPanel>
				<DialogTitle>Place</DialogTitle>
				<GuardedForm {...props} />
				<DialogClose>
					<button type="button">Cancel</button>
				</DialogClose>
			</DialogPanel>
		</Dialog>,
	)

	return onOpenChange
}

/** Whether the page asks the browser to hold the unload. */
const holdsUnload = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

describe('FormGuard in a panel', () => {
	it('closes at once while the form is clean', () => {
		const onOpenChange = renderDialog()

		fireEvent.click(screen.getByText('Cancel'))

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('keeps the panel open when the reader keeps editing', async () => {
		const onOpenChange = renderDialog()

		edit()

		fireEvent.click(screen.getByText('Cancel'))

		expect(await screen.findByText(TITLE)).toBeInTheDocument()

		await answer('Keep editing')

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('asks on Escape, and closes on Discard', async () => {
		const onOpenChange = renderDialog()

		edit()

		fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Escape' })

		expect(await screen.findByText(TITLE)).toBeInTheDocument()

		expect(onOpenChange).not.toHaveBeenCalled()

		await answer('Discard')

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('closes at once after a submit saves the values', async () => {
		const onOpenChange = renderDialog({ onSubmit: () => {} })

		edit()

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		fireEvent.click(screen.getByText('Cancel'))

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})
})

describe('FormGuard after a save with the form still open', () => {
	async function save() {
		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})
	}

	it('asks for an edit back to the first value', async () => {
		const onOpenChange = renderDialog({ defaultValues: { name: 'A' } })

		edit('B')

		await save()

		edit('A')

		fireEvent.click(screen.getByText('Cancel'))

		expect(await screen.findByText(TITLE)).toBeInTheDocument()

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('does not ask when the reader puts the saved value back', async () => {
		const onOpenChange = renderDialog({ defaultValues: { name: 'A' } })

		edit('B')

		await save()

		edit('C')

		edit('B')

		fireEvent.click(screen.getByText('Cancel'))

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('still asks after a handler that did not save', async () => {
		const onSettled = vi.fn()

		const onOpenChange = renderDialog({ onSubmit: () => ({ saved: false }), onSettled })

		edit()

		await save()

		fireEvent.click(screen.getByText('Cancel'))

		expect(await screen.findByText(TITLE)).toBeInTheDocument()

		expect(onOpenChange).not.toHaveBeenCalled()

		expect(onSettled).not.toHaveBeenCalled()
	})
})

describe('FormGuard with text that a control cannot read', () => {
	const typeDate = (value: string) =>
		act(async () => {
			fireEvent.change(screen.getByLabelText('Day'), { target: { value } })
		})

	it('asks while the field still has the focus, and closes on Discard', async () => {
		const onOpenChange = renderDialog({ children: <DateInput name="day" aria-label="Day" /> })

		await typeDate('05/0')

		fireEvent.keyDown(screen.getByLabelText('Day'), { key: 'Escape' })

		expect(await screen.findByText(TITLE)).toBeInTheDocument()

		await answer('Discard')

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('holds a text that came after a submit that ends late', async () => {
		const save = deferred<void>()

		const form = (mode: 'visible' | 'hidden') => (
			<UIProvider>
				<Activity mode={mode}>
					<GuardedForm onSubmit={() => save.promise}>
						<DateInput name="day" aria-label="Day" />
					</GuardedForm>
				</Activity>
			</UIProvider>
		)

		const { rerender } = renderUI(form('visible'))

		edit('B')

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		// The hide supersedes the submit, and the reader edits again.
		rerender(form('hidden'))

		rerender(form('visible'))

		await typeDate('05/0')

		await act(async () => save.resolve())

		expect(holdsUnload()).toBe(true)
	})

	it('holds a text over a field that holds null', async () => {
		renderUI(
			<UIProvider>
				<Form<{ day: Date | null }> defaultValues={{ day: null }}>
					<FormGuard />
					<DateInput name="day" aria-label="Day" />
				</Form>
			</UIProvider>,
		)

		await typeDate('05/0')

		expect(holdsUnload()).toBe(true)
	})

	it('does not ask after a save of a disabled date that held a text', async () => {
		const form = (disabled: boolean) => (
			<UIProvider>
				<Form<{ day?: Date }> defaultValues={{ day: new Date(2026, 4, 1) }}>
					<FormGuard />
					<DateInput name="day" aria-label="Day" disabled={disabled} />
				</Form>
			</UIProvider>
		)

		const { rerender } = renderUI(form(false))

		await typeDate('05/01/20')

		await act(async () => rerender(form(true)))

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		expect(holdsUnload()).toBe(false)
	})

	it('does not ask when another part writes the first value over a hidden text', async () => {
		const day = new Date(2026, 4, 1)

		function Restore() {
			const actions = useFormActions()

			return (
				<button type="button" onClick={() => actions?.setValue('day', day)}>
					Restore
				</button>
			)
		}

		const form = (mode: 'visible' | 'hidden') => (
			<UIProvider>
				<Form<{ day?: Date }> defaultValues={{ day }}>
					<FormGuard />
					<Restore />
					<Activity mode={mode}>
						<DateInput name="day" aria-label="Day" />
					</Activity>
				</Form>
			</UIProvider>
		)

		const { rerender } = renderUI(form('visible'))

		await typeDate('05/01/20')

		expect(holdsUnload()).toBe(true)

		await act(async () => rerender(form('hidden')))

		fireEvent.click(screen.getByText('Restore'))

		expect(holdsUnload()).toBe(false)
	})

	it('asks again for a new text after a discard that kept the form', async () => {
		// The parent keeps the panel open.
		renderDialog({ children: <DateInput name="day" aria-label="Day" /> })

		await typeDate('05/0')

		fireEvent.click(screen.getByText('Cancel'))

		await answer('Discard')

		await waitFor(() => expect(screen.queryByText(TITLE)).not.toBeInTheDocument())

		await typeDate('05/01')

		fireEvent.click(screen.getByText('Cancel'))

		expect(await screen.findByText(TITLE)).toBeInTheDocument()
	})

	it.each(['the reader deletes it', 'the field goes'])('does not ask after %s', async (end) => {
		const onOpenChange = vi.fn()

		const dialog = (shown: boolean) => (
			<UIProvider>
				<Dialog open onOpenChange={onOpenChange}>
					<DialogPanel>
						<DialogTitle>Place</DialogTitle>
						<GuardedForm>{shown && <DateInput name="day" aria-label="Day" />}</GuardedForm>
						<DialogClose>
							<button type="button">Cancel</button>
						</DialogClose>
					</DialogPanel>
				</Dialog>
			</UIProvider>
		)

		const { rerender } = renderUI(dialog(true))

		await typeDate('05/0')

		if (end === 'the field goes') await act(async () => rerender(dialog(false)))
		else await typeDate('')

		fireEvent.click(screen.getByText('Cancel'))

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})
})

describe('FormGuard with an open question', () => {
	it('drops the question and closes when a submit saves the edits', async () => {
		const save = deferred<undefined>()

		const onOpenChange = renderDialog({ onSubmit: () => save.promise })

		edit()

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		fireEvent.click(screen.getByText('Cancel'))

		expect(await screen.findByText(TITLE)).toBeInTheDocument()

		await act(async () => save.resolve(undefined))

		await waitFor(() => expect(screen.queryByText(TITLE)).not.toBeInTheDocument())

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('drops the question when the form goes away', async () => {
		const tree = (open: boolean) => (
			<UIProvider>
				<a href="/other">Go</a>
				{open && <GuardedForm />}
			</UIProvider>
		)

		const { rerender } = renderUI(tree(true))

		edit()

		fireEvent.click(screen.getByText('Go'))

		expect(await screen.findByText(TITLE)).toBeInTheDocument()

		rerender(tree(false))

		await waitFor(() => expect(screen.queryByText(TITLE)).not.toBeInTheDocument())
	})
})

describe('FormGuard on a link', () => {
	/** Renders the link beside the form, and reports the clicks that the guard lets pass. */
	function renderLinks(link: ReactNode) {
		// The test page cannot navigate, so the click stops here.
		const reached = vi.fn((event: Event) => event.preventDefault())

		document.addEventListener('click', reached)

		onTestFinished(() => document.removeEventListener('click', reached))

		render(
			<>
				{link}
				<GuardedForm />
			</>,
		)

		return reached
	}

	it('holds the click, and follows the link after Discard', async () => {
		const reached = renderLinks(<a href="/other">Go</a>)

		edit()

		fireEvent.click(screen.getByText('Go'))

		expect(reached).not.toHaveBeenCalled()

		await answer('Discard')

		await waitFor(() => expect(reached).toHaveBeenCalledOnce())
	})

	it('stays when the reader keeps editing, and asks the next time', async () => {
		const reached = renderLinks(<a href="/other">Go</a>)

		edit()

		fireEvent.click(screen.getByText('Go'))

		await answer('Keep editing')

		expect(reached).not.toHaveBeenCalled()

		fireEvent.click(screen.getByText('Go'))

		expect(reached).not.toHaveBeenCalled()
	})

	it('lets a click pass while the form is clean', () => {
		const reached = renderLinks(<a href="/other">Go</a>)

		fireEvent.click(screen.getByText('Go'))

		expect(reached).toHaveBeenCalledOnce()
	})

	it.each([
		['a new tab', { target: '_blank', href: '/other' }],
		['a download', { download: true, href: '/other' }],
		['a mail address', { href: 'mailto:a@b.c' }],
		['a hash of the page', { href: '#part' }],
		['a query of the page', { href: '?step=2' }],
	])('lets a link to %s pass', (_, props) => {
		const reached = renderLinks(<a {...props}>Go</a>)

		edit()

		fireEvent.click(screen.getByText('Go'))

		expect(reached).toHaveBeenCalledOnce()
	})

	it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }])(
		'lets a click for the browser pass: %o',
		(init) => {
			const reached = renderLinks(<a href="/other">Go</a>)

			edit()

			fireEvent.click(screen.getByText('Go'), init)

			expect(reached).toHaveBeenCalledOnce()
		},
	)
})

describe('FormGuard on a page unload', () => {
	it('holds the unload only while the form has an unsaved edit', async () => {
		render(<GuardedForm />)

		expect(holdsUnload()).toBe(false)

		edit()

		expect(holdsUnload()).toBe(true)

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		expect(holdsUnload()).toBe(false)

		edit('Cafe 2')

		expect(holdsUnload()).toBe(true)

		edit('Cafe')

		expect(holdsUnload()).toBe(false)
	})
})
