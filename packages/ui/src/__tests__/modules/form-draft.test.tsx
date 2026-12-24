import { act } from '@testing-library/react'
import { Activity, Fragment } from 'react'
import { beforeEach, describe, expect, vi } from 'vitest'
import { CreditCardInputCvv } from '../../components/credit-card-input'
import { DateInput } from '../../components/date-input'
import { Input } from '../../components/input'
import { PasswordInput } from '../../components/password-input'
import type { FormDraftProps, FormProps } from '../../modules/form'
import { Form, FormDraft, FormReset, useFormActions, useFormList } from '../../modules/form'
import { deferred, fireEvent, getSlot, renderUI, screen } from '../helpers'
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

function Rows({ pinType }: { pinType: string }) {
	const stops = useFormList<Values>('stops')

	return (
		<>
			{stops.rows.map((row, index) => (
				<Fragment key={row.key}>
					<Input name={`stops.${index}.city`} aria-label={`City ${index}`} />
					<Input name={`stops.${index}.pin`} type={pinType} aria-label={`Pin ${index}`} />
				</Fragment>
			))}
			<button type="button" onClick={() => stops.append({ city: '', pin: '' })}>
				Add
			</button>
		</>
	)
}

function renderRows(pinType = 'text') {
	return renderUI(
		<Form<Values> defaultValues={{ stops: [{ city: 'Oslo', pin: '' }] }}>
			<FormDraft name="place:new" />
			<Rows pinType={pinType} />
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

		renderDraft()

		expect(field('Name').value).toBe('Cafe')

		expect(field('City').value).toBe('Oslo')

		fireEvent.click(screen.getByText('Reset'))

		expect(field('Name').value).toBe('')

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

	it.each<[string, unknown]>([
		['did not save', { saved: false }],
		['gave an issue', { fieldErrors: { name: 'Taken.' } }],
	])('keeps the draft when a submit that %s ends after the form closed', async (_, result) => {
		const save = deferred<unknown>()

		const { container, unmount } = renderDraft({ onSubmit: () => save.promise })

		type('Name', 'Cafe')

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		unmount()

		await act(async () => save.resolve(result))

		expect(stored()).toEqual({ name: 'Cafe' })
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

	it('keeps the rows of a list, and puts them back', () => {
		const { unmount } = renderRows()

		type('City 0', 'Rome')

		fireEvent.click(screen.getByText('Add'))

		type('City 1', 'Bari')

		unmount()

		expect(stored()).toEqual({
			stops: [
				{ city: 'Rome', pin: '' },
				{ city: 'Bari', pin: '' },
			],
		})

		renderRows()

		expect(field('City 0').value).toBe('Rome')

		expect(field('City 1').value).toBe('Bari')
	})

	it('keeps an edit of one row', () => {
		const { unmount } = renderRows()

		type('City 0', 'Rome')

		unmount()

		expect(stored()).toEqual({ stops: [{ city: 'Rome', pin: '' }] })
	})

	it('holds the last date while the reader types a new one', async ({ clock }) => {
		const day = new Date(2026, 4, 1)

		renderUI(
			<Form<Values> defaultValues={{ day, stops: [{ city: 'Oslo', day }] }}>
				<FormDraft name="place:new" />
				<DateInput name="day" aria-label="Day" />
				<Input name="stops.0.city" aria-label="City 0" />
				<DateInput name="stops.0.day" aria-label="Day 0" />
			</Form>,
		)

		await act(async () => type('Day', '05/01/202'))

		await act(async () => type('Day', '05/01/20'))

		await act(async () => type('Day 0', '05/01/20'))

		type('City 0', 'Rome')

		await clock.advance(300)

		const date = { $date: day.getTime() }

		expect(stored()).toEqual({ day: date, stops: [{ city: 'Rome', day: date }] })

		await act(async () => type('Day', ''))

		await clock.advance(300)

		expect(stored().day).toEqual({ $undefined: true })
	})

	it('stores the last date on time when the reader leaves the field', async ({ clock }) => {
		renderUI(
			<Form<Values> defaultValues={{ day: new Date(2026, 4, 1) }}>
				<FormDraft name="place:new" />
				<DateInput name="day" aria-label="Day" />
			</Form>,
		)

		await act(async () => type('Day', '05/01/20'))

		await clock.advance(200)

		await act(async () => fireEvent.blur(field('Day')))

		await clock.advance(100)

		expect(stored()).not.toBeNull()
	})

	it('holds null under a text in a field that had no date', async () => {
		const { unmount } = renderUI(
			<Form<Values> defaultValues={{ stops: [{ city: 'Oslo', day: null }] }}>
				<FormDraft name="place:new" />
				<Input name="stops.0.city" aria-label="City 0" />
				<DateInput name="stops.0.day" aria-label="Day 0" />
			</Form>,
		)

		await act(async () => type('Day 0', '05/0'))

		type('City 0', 'Rome')

		unmount()

		expect(stored()).toEqual({ stops: [{ city: 'Rome', day: null }] })
	})

	it('holds a value that another part writes over the text of a hidden date', async ({ clock }) => {
		const next = new Date(2026, 5, 1)

		function Actions() {
			const actions = useFormActions()

			return (
				<>
					<button type="button" onClick={() => actions?.setValue('day', next)}>
						Set
					</button>
					<button type="button" onClick={() => actions?.setValue('stops', [])}>
						Empty
					</button>
				</>
			)
		}

		const form = (mode: 'visible' | 'hidden') => (
			<Form<Values> defaultValues={{ day: undefined, stops: [{ day: next }] }}>
				<FormDraft name="place:new" />
				<Actions />
				<Activity mode={mode}>
					<DateInput name="day" aria-label="Day" />
					<DateInput name="stops.0.day" aria-label="Day 0" />
				</Activity>
			</Form>
		)

		const { rerender } = renderUI(form('visible'))

		await act(async () => type('Day', '05/0'))

		await act(async () => type('Day 0', '05/0'))

		await act(async () => rerender(form('hidden')))

		fireEvent.click(screen.getByText('Set'))

		fireEvent.click(screen.getByText('Empty'))

		await clock.advance(300)

		expect(stored()).toEqual({ day: { $date: next.getTime() }, stops: [] })
	})

	it('never stores a list with a password in a row', () => {
		const { unmount } = renderRows('password')

		type('Pin 0', '1234')

		unmount()

		expect(stored()).toBeNull()
	})

	it('announces the restored edits', async ({ clock }) => {
		sessionStorage.setItem(KEY, '{"name":"Cafe"}')

		renderDraft()

		await clock.advance(1000)

		expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(
			'Your unsaved changes are restored.',
		)
	})

	it('drops a draft that the record already holds, and announces nothing', async ({ clock }) => {
		sessionStorage.setItem(KEY, '{"name":"Cafe"}')

		renderDraft({ defaultValues: { name: 'Cafe', city: 'Oslo' } })

		await clock.advance(1000)

		expect(stored()).toBeNull()

		expect(document.body).not.toHaveTextContent('Your unsaved changes are restored.')
	})

	it('announces nothing when there is no draft', async ({ clock }) => {
		renderDraft()

		type('Name', 'Cafe')

		await clock.advance(1000)

		expect(document.body).not.toHaveTextContent('Your unsaved changes are restored.')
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
