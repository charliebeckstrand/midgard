import { act } from '@testing-library/react'
import { beforeEach, describe, expect, vi } from 'vitest'
import { CreditCardInputCvv } from '../../components/credit-card-input'
import { Input } from '../../components/input'
import { PasswordInput } from '../../components/password-input'
import type { FormDraftProps, FormProps } from '../../modules/form'
import { Form, FormDraft, FormReset } from '../../modules/form'
import { bySlot, deferred, fireEvent, getSlot, renderUI, screen } from '../helpers'
import { it } from '../helpers/fake-clock'

type Values = Record<string, unknown>

const KEY = 'ui.form-draft.place:new'

const stored = () => JSON.parse(sessionStorage.getItem(KEY) ?? 'null')

function renderDraft(form: Partial<FormProps<Values>> = {}, draft: Partial<FormDraftProps> = {}) {
	return renderUI(
		<Form<Values> defaultValues={{ name: '', city: 'Oslo' }} {...form}>
			<FormDraft name="place:new" {...draft} />
			<Input name="name" aria-label="Name" />
			<Input name="city" aria-label="City" />
			<Input name="pin" type="password" aria-label="Pin" />
			<PasswordInput name="secret" defaultVisible aria-label="Secret" />
			<CreditCardInputCvv name="cvv" aria-label="Code" />
			<FormReset>Reset</FormReset>
		</Form>,
	)
}

const type = (label: string, value: string) =>
	fireEvent.change(screen.getByLabelText(label), { target: { value } })

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)

beforeEach(() => {
	// Not after each test, because the unmount of the cleanup writes a draft.
	sessionStorage.clear()
})

describe('FormDraft', () => {
	it('stores the changed fields after a pause in the edits', async ({ clock }) => {
		renderDraft()

		type('Name', 'Ca')

		await clock.advance(200)

		type('Name', 'Cafe')

		await clock.advance(200)

		expect(stored()).toBeNull()

		await clock.advance(100)

		expect(stored()).toEqual({ name: 'Cafe' })
	})

	it('stores at once when the page goes away', () => {
		renderDraft()

		type('Name', 'Cafe')

		fireEvent(window, new Event('pagehide'))

		expect(stored()).toEqual({ name: 'Cafe' })
	})

	it('stores at once when the page hides', () => {
		renderDraft()

		type('Name', 'Cafe')

		fireEvent(document, new Event('visibilitychange'))

		expect(stored()).toBeNull()

		vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')

		fireEvent(document, new Event('visibilitychange'))

		expect(stored()).toEqual({ name: 'Cafe' })
	})

	it('puts the edits back at the next mount, over the defaults', () => {
		const { unmount } = renderDraft()

		type('Name', 'Cafe')

		unmount()

		const { container } = renderDraft()

		expect(field('Name').value).toBe('Cafe')

		expect(field('City').value).toBe('Oslo')

		expect(getSlot(container, 'form-draft')).toHaveTextContent('Your unsaved changes are restored.')

		fireEvent.click(screen.getByText('Reset'))

		expect(field('Name').value).toBe('')

		expect(bySlot(container, 'form-draft')).toBeNull()

		expect(stored()).toBeNull()
	})

	it('shows no line for edits that it did not put back', () => {
		const { container } = renderDraft()

		type('Name', 'Cafe')

		expect(bySlot(container, 'form-draft')).toBeNull()
	})

	it('drops the edits on Discard, and moves the focus to the first field', () => {
		sessionStorage.setItem(KEY, '{"name":"Cafe"}')

		const onSubmit = vi.fn()

		const { container, unmount } = renderDraft({ onSubmit })

		fireEvent.click(screen.getByText('Discard'))

		expect(onSubmit).not.toHaveBeenCalled()

		expect(field('Name').value).toBe('')

		expect(field('Name')).toHaveFocus()

		expect(bySlot(container, 'form-draft')).toBeNull()

		unmount()

		expect(stored()).toBeNull()
	})

	it('deletes the draft when a submit saves, also when the form then closes', async ({ clock }) => {
		let close = () => {}

		const { unmount } = renderDraft({ onSubmit: () => {}, onSettled: () => close() })

		close = unmount

		type('Name', 'Cafe')

		await clock.advance(300)

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		expect(stored()).toBeNull()
	})

	it.each<[string, FormProps<Values>['onSubmit'], string | null]>([
		['deletes the draft when a submit saves', () => undefined, null],
		['keeps the draft when a submit returns an issue', () => ({ formError: 'Busy' }), 'Cafe'],
		[
			'keeps the draft when a helper sets an issue of a field',
			(_, { setErrors }) => setErrors({ name: 'Taken' }),
			'Cafe',
		],
		[
			'keeps the draft when a helper sets an issue of the form',
			(_, { setFormError }) => setFormError('Busy'),
			'Cafe',
		],
	])('%s after the form is gone', async (_, onSubmit, name) => {
		const answer = deferred()

		const { unmount } = renderDraft({
			onSubmit: async (...args) => {
				await answer.promise

				return onSubmit?.(...args)
			},
		})

		type('Name', 'Cafe')

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		unmount()

		expect(stored()).toEqual({ name: 'Cafe' })

		await act(async () => answer.resolve())

		expect(stored()).toEqual(name === null ? null : { name })
	})

	it('keeps the draft of a new form when the submit of the old one saves', async ({ signal }) => {
		const save = deferred<undefined>()

		const { unmount } = renderDraft({ onSubmit: () => save.promise })

		type('Name', 'Cafe')

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		signal.throwIfAborted()

		unmount()

		sessionStorage.setItem(KEY, '{"name":"Bar"}')

		await act(async () => save.resolve(undefined))

		expect(stored()).toEqual({ name: 'Bar' })
	})

	it('stays saved when an older submit ends after a reset and a newer save', async ({ clock }) => {
		const older = deferred<undefined>()

		const results = [older.promise, undefined]

		const { container } = renderDraft({ onSubmit: () => results.shift() })

		const submit = () =>
			act(async () => {
				fireEvent.submit(getSlot(container, 'form'))
			})

		type('Name', 'Cafe')

		await submit()

		fireEvent.reset(getSlot(container, 'form'))

		type('Name', 'Cafe 2')

		await submit()

		await act(async () => older.resolve(undefined))

		await clock.advance(300)

		expect(stored()).toBeNull()
	})

	it('deletes the draft when a reset closes the form', async ({ clock }) => {
		let close = () => {}

		const { unmount } = renderDraft({ onReset: () => close() })

		close = unmount

		type('Name', 'Cafe')

		await clock.advance(300)

		fireEvent.click(screen.getByText('Reset'))

		expect(stored()).toBeNull()
	})

	it('keeps the draft when a submit fails, and starts a new one after a save', async ({
		clock,
	}) => {
		let fails = true

		const { container } = renderDraft({
			onSubmit: () => (fails ? { formError: 'Busy' } : undefined),
		})

		const submit = () =>
			act(async () => {
				fireEvent.submit(getSlot(container, 'form'))
			})

		type('Name', 'Cafe')

		await clock.advance(300)

		await submit()

		expect(stored()).toEqual({ name: 'Cafe' })

		fails = false

		await submit()

		expect(stored()).toBeNull()

		type('Name', 'Cafe 2')

		await clock.advance(300)

		expect(stored()).toEqual({ name: 'Cafe 2' })
	})

	it('puts back the draft of a new name, and deletes it after a reset', () => {
		const form = (name: string) => (
			<Form<Values> defaultValues={{ name: '' }}>
				<FormDraft name={name} />
				<Input name="name" aria-label="Name" />
				<FormReset>Reset</FormReset>
			</Form>
		)

		const { rerender } = renderUI(form('place:old'))

		type('Name', 'Cafe')

		sessionStorage.setItem(KEY, '{"name":"Bar"}')

		rerender(form('place:new'))

		expect(field('Name').value).toBe('Bar')

		fireEvent.click(screen.getByText('Reset'))

		expect(stored()).toBeNull()
	})

	it('does not put back a field that the draft now omits', () => {
		sessionStorage.setItem(KEY, '{"name":"Cafe","city":"Rome"}')

		renderDraft({}, { omit: ['city'] })

		expect(field('Name').value).toBe('Cafe')

		expect(field('City').value).toBe('Oslo')
	})

	it('announces the restored edits', async ({ clock }) => {
		sessionStorage.setItem(KEY, '{"name":"Cafe"}')

		renderDraft()

		await clock.advance(1000)

		expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(
			'Your unsaved changes are restored.',
		)
	})

	it('says nothing when the record already holds the edits of the draft', async ({ clock }) => {
		sessionStorage.setItem(KEY, '{"name":"Cafe"}')

		const { container } = renderDraft({ defaultValues: { name: 'Cafe', city: 'Oslo' } })

		await clock.advance(1000)

		expect(bySlot(container, 'form-draft')).toBeNull()

		expect(document.body).not.toHaveTextContent('Your unsaved changes are restored.')
	})

	it('takes the layout props of the caller', () => {
		sessionStorage.setItem(KEY, '{"name":"Cafe"}')

		const { container } = renderDraft({}, { className: 'mt-4', id: 'draft' })

		expect(getSlot(container, 'form-draft')).toHaveAttribute('id', 'draft')

		expect(getSlot(container, 'form-draft')).toHaveClass('mt-4')
	})

	it('does not show the line again for a new edit after a save', async () => {
		sessionStorage.setItem(KEY, '{"name":"Cafe"}')

		const { container } = renderDraft()

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		type('Name', 'Cafe 2')

		expect(bySlot(container, 'form-draft')).toBeNull()
	})

	it('deletes the draft when the reader puts the default back', async ({ clock }) => {
		renderDraft()

		type('Name', 'Cafe')

		await clock.advance(300)

		type('Name', '')

		expect(stored()).toBeNull()
	})

	it('never stores a password, a card field, or an omitted field', async ({ clock }) => {
		renderDraft({}, { omit: ['city'] })

		type('Name', 'Cafe')

		type('City', 'Rome')

		type('Pin', '1234')

		type('Secret', 'hunter2')

		type('Code', '123')

		await clock.advance(300)

		expect(stored()).toEqual({ name: 'Cafe' })
	})

	it('works with no draft when the storage throws', async ({ clock }) => {
		vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
			throw new Error('blocked')
		})

		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new Error('full')
		})

		renderDraft()

		type('Name', 'Cafe')

		await clock.advance(300)

		expect(field('Name').value).toBe('Cafe')
	})
})
