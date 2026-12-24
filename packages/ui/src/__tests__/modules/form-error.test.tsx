import { act } from '@testing-library/react'
import { useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Field, Label } from '../../components/fieldset'
import { Input } from '../../components/input'
import type { FormProps, FormSchema } from '../../modules/form'
import {
	Form,
	FormError,
	FormErrorSummary,
	schemaResolver,
	useFormActions,
	useFormStatus,
} from '../../modules/form'
import { bySlot, deferred, fireEvent, getSlot, renderUI, screen } from '../helpers'

type Values = { email: string; password: string }

const defaults: Values = { email: 'a@b.c', password: 'x' }

/** A form with the issue of the whole form, two bound fields, and an optional summary. */
function renderLogin(props: Partial<FormProps<Values>> = {}, summary = false) {
	return renderUI(
		<Form<Values> defaultValues={defaults} {...props}>
			{summary ? <FormErrorSummary /> : <FormError />}
			<Field>
				<Label>Email</Label>
				<Input name="email" />
			</Field>
			<Field>
				<Label>Password</Label>
				<Input name="password" />
			</Field>
		</Form>,
	)
}

async function submit(container: HTMLElement) {
	await act(async () => {
		fireEvent.submit(getSlot(container, 'form'))
	})
}

/** Renders the form-level `valid` flag. */
function Valid() {
	return <span data-testid="valid">{String(useFormStatus()?.valid)}</span>
}

const FAILED = 'Submitting did not complete. Try again.'

describe('FormError', () => {
	it.each([false, true])(
		'shows the default message for a throw, with a summary: %s',
		async (summary) => {
			const failure = new Error('ECONNREFUSED 10.0.0.1')

			const onSettled = vi.fn()

			const { container } = renderLogin(
				{ onSubmit: () => Promise.reject(failure), onSettled },
				summary,
			)

			await submit(container)

			expect(screen.getByRole('alert')).toHaveTextContent(FAILED)

			expect(screen.queryByText(/ECONNREFUSED/)).toBeNull()

			expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: false, error: failure })
		},
	)

	it('leaves the summary closed when onSettled resets the form', async () => {
		let reset = () => {}

		function Reset() {
			const actions = useFormActions()

			useEffect(() => {
				reset = () => actions?.reset()
			}, [actions])

			return null
		}

		const { container } = renderUI(
			<Form<Values>
				defaultValues={defaults}
				validate={{ email: (value) => (value === 'b' ? 'Enter an email.' : undefined) }}
				validateOn="change"
				onSubmit={() => Promise.reject(new Error('x'))}
				onSettled={() => reset()}
			>
				<FormErrorSummary />
				<Input name="email" aria-label="Email" />
				<Reset />
			</Form>,
		)

		await submit(container)

		fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'b' } })

		expect(bySlot(container, 'form-error-summary')).toBeNull()
	})

	it('keeps an issue that the handler set before it threw', async () => {
		const { container } = renderLogin({
			onSubmit: (_, helpers) => {
				helpers.setFormError('The card was declined.')

				throw new Error('declined')
			},
		})

		await submit(container)

		expect(screen.getByRole('alert')).toHaveTextContent('The card was declined.')
	})

	it('keeps a field issue that the handler set before it threw, and adds none', async () => {
		const { container } = renderLogin({
			onSubmit: (_, helpers) => {
				helpers.setErrors({ email: 'Taken.' })

				throw new Error('taken')
			},
		})

		await submit(container)

		expect(screen.getByLabelText('Email')).toBeInvalid()

		expect(screen.getByLabelText('Email')).toHaveFocus()

		expect(bySlot(container, 'form-error')).toBeNull()
	})

	it('shows no message for a throw of a submit that a reset superseded', async () => {
		const pending = deferred<void>()

		const { container } = renderLogin({ onSubmit: () => pending.promise })

		await submit(container)

		fireEvent.reset(getSlot(container, 'form'))

		await act(async () => pending.reject(new Error('late')))

		expect(bySlot(container, 'form-error')).toBeNull()
	})

	it('lets onSettled replace the default message', async () => {
		function Replace() {
			const actions = useFormActions()

			useEffect(() => {
				replace = () => actions?.setFormError('Offline.')
			}, [actions])

			return null
		}

		let replace = () => {}

		const { container } = renderUI(
			<Form<Values>
				defaultValues={defaults}
				onSubmit={() => Promise.reject(new Error('x'))}
				onSettled={() => replace()}
			>
				<FormError />
				<Replace />
			</Form>,
		)

		await submit(container)

		expect(screen.getAllByRole('alert')).toHaveLength(1)

		expect(screen.getByRole('alert')).toHaveTextContent('Offline.')
	})

	it('stays valid with an issue of the whole form, because no field has an issue', async () => {
		const { container } = renderUI(
			<Form<Values> defaultValues={defaults} onSubmit={() => Promise.reject(new Error('x'))}>
				<FormError />
				<Valid />
			</Form>,
		)

		await submit(container)

		expect(screen.getByRole('alert')).toBeInTheDocument()

		expect(screen.getByTestId('valid')).toHaveTextContent('true')
	})

	it('renders nothing while the form has no issue of the whole form', () => {
		const { container } = renderLogin()

		expect(bySlot(container, 'form-error')).toBeNull()
	})

	it('shows a { formError } return as an alert, and keeps the attempt mid-flow', async () => {
		const onSettled = vi.fn()

		const { container } = renderLogin({
			onSubmit: () => ({ formError: 'Invalid credentials' }),
			onSettled,
		})

		await submit(container)

		const alert = getSlot(container, 'form-error')

		expect(alert).toHaveTextContent('Invalid credentials')

		expect(alert).toHaveRole('alert')

		// An issue of the whole form is no success.
		expect(onSettled).not.toHaveBeenCalled()
	})

	it('treats an empty formError as no issue, so the submit settles', async () => {
		const onSettled = vi.fn()

		const { container } = renderLogin({ onSubmit: () => ({ formError: '' }), onSettled })

		await submit(container)

		expect(bySlot(container, 'form-error')).toBeNull()

		expect(onSettled).toHaveBeenCalledWith({ ok: true, values: defaults })
	})

	it('shows the issue from helpers.setFormError', async () => {
		const { container } = renderLogin({
			onSubmit: (_values, helpers) => helpers.setFormError('The server is down'),
		})

		await submit(container)

		expect(getSlot(container, 'form-error')).toHaveTextContent('The server is down')
	})

	it('settles the submit when helpers.setFormError clears the issue with an empty message', async () => {
		const onSettled = vi.fn()

		const { container } = renderLogin({
			onSubmit: (_values, helpers) => helpers.setFormError(''),
			onSettled,
		})

		await submit(container)

		expect(bySlot(container, 'form-error')).toBeNull()

		expect(onSettled).toHaveBeenCalledWith({ ok: true, values: defaults })
	})

	it('clears the issue on the next submit and on a reset, and shows no close button', async () => {
		let answer: string | undefined = 'Invalid credentials'

		const { container } = renderLogin({ onSubmit: () => ({ formError: answer }) })

		await submit(container)

		answer = undefined

		await submit(container)

		expect(bySlot(container, 'form-error')).toBeNull()

		answer = 'Invalid credentials'

		await submit(container)

		await act(async () => {
			fireEvent.reset(getSlot(container, 'form'))
		})

		expect(bySlot(container, 'form-error')).toBeNull()

		await submit(container)

		expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
	})

	it('sets and clears the issue through useFormActions', () => {
		function Trigger() {
			const actions = useFormActions()

			return (
				<button type="button" onClick={() => actions?.setFormError('Session expired')}>
					Expire
				</button>
			)
		}

		const { container } = renderUI(
			<Form<Values> defaultValues={defaults}>
				<FormError />
				<Trigger />
			</Form>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Expire' }))

		expect(getSlot(container, 'form-error')).toHaveTextContent('Session expired')
	})

	it('refuses a submit on an issue of the whole form from a schemaResolver schema', async () => {
		// A schema whose rule over the whole record has no field (`path: []`).
		const schema: FormSchema = {
			'~standard': {
				version: 1,
				vendor: 'test',
				validate: (value) =>
					(value as Values).password === 'x'
						? { issues: [{ path: [], message: 'Pick a stronger password' }] }
						: { value },
			},
		}

		const onSubmit = vi.fn()

		const onInvalidSubmit = vi.fn()

		const { container } = renderLogin({
			validate: schemaResolver(schema, defaults),
			onSubmit,
			onInvalidSubmit,
		})

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		expect(getSlot(container, 'form-error')).toHaveTextContent('Pick a stronger password')

		// No field has an issue, so the map is empty and the issue comes second.
		expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith({}, 'Pick a stronger password')
	})

	it('shows a new alert when a second submit fails with the same issue', async () => {
		// The rule of the whole form refuses each submit with the same issue, so the
		// issue does not clear between the two submits.
		const schema: FormSchema = {
			'~standard': {
				version: 1,
				vendor: 'test',
				validate: () => ({ issues: [{ path: [], message: 'Pick a stronger password' }] }),
			},
		}

		const { container } = renderLogin({ validate: schemaResolver(schema, defaults) })

		await submit(container)

		const first = getSlot(container, 'form-error')

		await submit(container)

		// A new alert node, so that a screen reader speaks the issue again.
		const second = getSlot(container, 'form-error')

		expect(second).not.toBe(first)

		expect(second).toHaveTextContent('Pick a stronger password')
	})
	it('keeps the alert that a helper showed when the attempt settles later', async () => {
		const pending = deferred()

		const { container } = renderLogin({
			onSubmit: async (_, helpers) => {
				helpers.setFormError('Account locked')

				await pending.promise
			},
		})

		await submit(container)

		const shown = getSlot(container, 'form-error')

		await act(async () => {
			pending.resolve()

			await pending.promise
		})

		// The failure of the attempt is not a new write, so no new alert speaks the
		// issue a second time.
		expect(getSlot(container, 'form-error')).toBe(shown)
	})
})

describe('FormErrorSummary with an issue of the whole form', () => {
	it('lists the issue first, as text, and takes the focus', async () => {
		const { container } = renderLogin(
			{ onSubmit: () => ({ formError: 'Invalid credentials', fieldErrors: { email: 'Unknown' } }) },
			true,
		)

		await submit(container)

		const summary = getSlot(container, 'form-error-summary')

		const rows = summary.querySelectorAll('li')

		expect(rows[0]).toHaveTextContent('Invalid credentials')

		expect(rows[0]?.querySelector('a')).toBeNull()

		expect(rows[1]).toHaveTextContent('Unknown')

		expect(summary).toHaveFocus()
	})
})
