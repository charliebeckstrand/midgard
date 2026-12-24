import { act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CreditCardInputCvv } from '../../components/credit-card-input'
import { Input } from '../../components/input'
import { PasswordInput } from '../../components/password-input'
import type { FormDraftProps, FormProps } from '../../modules/form'
import { Form, FormDraft, FormReset } from '../../modules/form'
import { bySlot, fireEvent, getSlot, renderUI, screen } from '../helpers'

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

const pause = (ms: number) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
	vi.useFakeTimers()
})

afterEach(() => {
	vi.useRealTimers()

	sessionStorage.clear()
})

describe('FormDraft', () => {
	it('stores the changed fields after a pause in the edits', () => {
		renderDraft()

		type('Name', 'Ca')

		pause(200)

		type('Name', 'Cafe')

		pause(200)

		expect(stored()).toBeNull()

		pause(100)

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

	it('deletes the draft when a submit saves, also when the form then closes', async () => {
		let close = () => {}

		const { unmount } = renderDraft({ onSubmit: () => {}, onSettled: () => close() })

		close = unmount

		type('Name', 'Cafe')

		pause(300)

		await act(async () => {
			fireEvent.submit(getSlot(document.body, 'form'))
		})

		expect(stored()).toBeNull()
	})

	it('keeps the draft when a submit fails, and starts a new one after a save', async () => {
		let fails = true

		const { container } = renderDraft({
			onSubmit: () => (fails ? { formError: 'Busy' } : undefined),
		})

		const submit = () =>
			act(async () => {
				fireEvent.submit(getSlot(container, 'form'))
			})

		type('Name', 'Cafe')

		pause(300)

		await submit()

		expect(stored()).toEqual({ name: 'Cafe' })

		fails = false

		await submit()

		expect(stored()).toBeNull()

		type('Name', 'Cafe 2')

		pause(300)

		expect(stored()).toEqual({ name: 'Cafe 2' })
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

	it('deletes the draft when the reader puts the default back', () => {
		renderDraft()

		type('Name', 'Cafe')

		pause(300)

		type('Name', '')

		expect(stored()).toBeNull()
	})

	it('never stores a password, a card field, or an omitted field', () => {
		renderDraft({}, { omit: ['city'] })

		type('Name', 'Cafe')

		type('City', 'Rome')

		type('Pin', '1234')

		type('Secret', 'hunter2')

		type('Code', '123')

		pause(300)

		expect(stored()).toEqual({ name: 'Cafe' })
	})

	it('works with no draft when the storage throws', () => {
		vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
			throw new Error('blocked')
		})

		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new Error('full')
		})

		renderDraft()

		type('Name', 'Cafe')

		pause(300)

		expect(field('Name').value).toBe('Cafe')
	})
})
