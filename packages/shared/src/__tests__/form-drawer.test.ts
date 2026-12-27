// @vitest-environment jsdom
import { act, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createElement as h } from 'react'
import { Input } from 'ui/input'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FormDrawerProps } from '../form-drawer'
import { FormDrawer } from '../form-drawer'

type Values = { name: string }

/** Renders in the provider that holds the question of the drawer. */
const render = (ui: ReactElement) => renderBare(ui, { wrapper: UIProvider })

// Not after each test, because the unmount of the cleanup writes a draft.
beforeEach(() => {
	sessionStorage.clear()
})

/** A promise and the functions that settle it. */
function deferred() {
	let resolve: () => void = () => {}

	let reject: (error: Error) => void = () => {}

	const promise = new Promise<undefined>((done, fail) => {
		resolve = () => done(undefined)

		reject = fail
	})

	return { promise, resolve, reject }
}

/** The props of a drawer that is open on the record of `formKey`. */
function props(
	formKey: string,
	overrides: Partial<FormDrawerProps<Values>> = {},
): FormDrawerProps<Values> {
	return {
		open: true,
		onOpenChange: vi.fn(),
		title: 'Edit place',
		submit: 'Save',
		editing: true,
		formKey,
		draft: `user:${formKey}`,
		defaultValues: { name: formKey },
		validate: undefined,
		onSubmit: async () => undefined,
		children: null,
		...overrides,
	}
}

describe('FormDrawer', () => {
	it('closes after a submit that succeeds', async () => {
		const onOpenChange = vi.fn()

		render(h(FormDrawer<Values>, props('a', { onOpenChange })))

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Save' }))
		})

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('shows that the submit button is busy while a submit is in flight', async () => {
		const save = deferred()

		render(h(FormDrawer<Values>, props('a', { onSubmit: () => save.promise })))

		const button = screen.getByRole('button', { name: 'Save' })

		await act(async () => {
			fireEvent.click(button)
		})

		expect(button).toHaveAttribute('aria-busy', 'true')

		await act(async () => save.resolve())

		expect(button).not.toHaveAttribute('aria-busy')
	})

	// The fields scroll, so a message among them can be out of view.
	it('shows the message of a submit that fails at the buttons', async () => {
		render(
			h(
				FormDrawer<Values>,
				props('a', {
					onSubmit: async () => {
						throw new Error('The list is full.')
					},
				}),
			),
		)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Save' }))
		})

		const alert = screen.getByRole('alert')

		expect(alert).toHaveTextContent('The list is full.')

		expect(alert.closest('[data-slot="drawer-footer"]')).not.toBeNull()
	})

	// `Form` reads an empty issue as no issue, so a failure with no message
	// would close the drawer as a success and lose the entry.
	it('stays open with fixed words after a submit that fails with no message', async () => {
		const onOpenChange = vi.fn()

		render(
			h(
				FormDrawer<Values>,
				props('a', {
					onOpenChange,
					onSubmit: async () => {
						throw new Error()
					},
				}),
			),
		)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Save' }))
		})

		expect(onOpenChange).not.toHaveBeenCalled()

		expect(screen.getByText('The write did not complete. Try again.')).toBeInTheDocument()
	})

	// A slow save of one record that lands after the reader opened another
	// record does not close the form of the other record.
	it('does not close the form of another record when an earlier submit succeeds', async () => {
		const save = deferred()

		const onOpenChange = vi.fn()

		const { rerender } = render(
			h(FormDrawer<Values>, props('a', { onOpenChange, onSubmit: () => save.promise })),
		)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Save' }))
		})

		rerender(h(FormDrawer<Values>, props('b', { onOpenChange })))

		await act(async () => save.resolve())

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('does not show the message of an earlier submit in the form of another record', async () => {
		const save = deferred()

		const { rerender } = render(h(FormDrawer<Values>, props('a', { onSubmit: () => save.promise })))

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Save' }))
		})

		rerender(h(FormDrawer<Values>, props('b')))

		await act(async () => save.reject(new Error('The list is full.')))

		expect(screen.queryByText('The list is full.')).toBeNull()
	})

	it('tells which fields refuse a submit', async () => {
		const onInvalidSubmit = vi.fn()

		const onSubmit = vi.fn(async () => undefined)

		const validate = { name: () => 'Enter a name.' }

		render(h(FormDrawer<Values>, props('a', { validate, onInvalidSubmit, onSubmit })))

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Save' }))
		})

		expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith({ name: ['Enter a name.'] }, null)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('asks before Cancel drops an entry, and closes on Discard', async () => {
		const onOpenChange = vi.fn()

		const onSubmit = vi.fn(async () => undefined)

		const children = h(Input, { name: 'name', 'aria-label': 'Name' })

		render(h(FormDrawer<Values>, props('a', { onOpenChange, onSubmit, children })))

		fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Cafe' } })

		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

		expect(onOpenChange).not.toHaveBeenCalled()

		const discard = await screen.findByRole('button', { name: 'Discard' })

		await act(async () => {
			fireEvent.click(discard)
		})

		expect(onOpenChange).toHaveBeenCalledWith(false)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('keeps the entry of a record for the next mount, apart from other records', () => {
		const children = h(Input, { name: 'name', 'aria-label': 'Name' })

		const { unmount } = render(h(FormDrawer<Values>, props('a', { children })))

		fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Cafe' } })

		unmount()

		const { unmount: unmountOther } = render(h(FormDrawer<Values>, props('b', { children })))

		expect(screen.getByLabelText('Name')).toHaveValue('b')

		unmountOther()

		render(h(FormDrawer<Values>, props('a', { children })))

		expect(screen.getByLabelText('Name')).toHaveValue('Cafe')
	})
})
