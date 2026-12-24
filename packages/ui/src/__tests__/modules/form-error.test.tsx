import { act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Field, Label, Message } from '../../components/fieldset'
import { FileUploadInput } from '../../components/file-upload'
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

describe('FormError with an issue of a field that is not on the page', () => {
	const refusal = { fieldErrors: { token: 'The invite expired.' } }

	const alert = () => screen.queryByRole('alert')

	function renderInvite(field?: ReactNode, onSubmit: () => unknown = () => refusal) {
		const form = (child?: ReactNode) => (
			<Form defaultValues={{ email: '', token: '' }} onSubmit={onSubmit}>
				<FormError />
				{child}
			</Form>
		)

		const view = renderUI(form(field))

		return { ...view, show: (child?: ReactNode) => view.rerender(form(child)) }
	}

	it('shows the issue, and speaks it again for each failure', async () => {
		const { container } = renderInvite()

		await submit(container)

		expect(alert()).toHaveTextContent('The invite expired.')

		const first = alert()

		await submit(container)

		expect(alert()).toHaveTextContent('The invite expired.')

		expect(alert()).not.toBe(first)

		await act(async () => {
			fireEvent.reset(getSlot(container, 'form'))
		})

		expect(alert()).toBeNull()
	})

	it('speaks an issue once when the handler writes it and then waits', async () => {
		let pending = deferred<void>()

		const { container } = renderUI(
			<Form
				defaultValues={{ token: '' }}
				onSubmit={(_, helpers) => {
					helpers.setErrors({ token: 'Expired.' })

					return pending.promise
				}}
			>
				<FormError />
			</Form>,
		)

		await submit(container)

		await act(async () => pending.resolve())

		pending = deferred<void>()

		await submit(container)

		const written = alert()

		expect(written).toHaveTextContent('Expired.')

		await act(async () => pending.resolve())

		expect(alert()).toBe(written)
	})

	it('keeps the alert when a write before the first failure adds an issue that it does not show', async () => {
		const written = deferred<void>()

		const { container } = renderUI(
			<Form
				defaultValues={{ token: '' }}
				onSubmit={async (_, helpers) => {
					helpers.setFormError('Not saved.')

					await written.promise

					helpers.setErrors({ token: 'Expired.' })

					await new Promise(() => {})
				}}
			>
				<FormError />
			</Form>,
		)

		await submit(container)

		const first = alert()

		await act(async () => written.resolve())

		expect(alert()).toBe(first)
	})

	it.each<[string, ReactNode, boolean]>([
		['of a field with a control', <Input key="f" name="token" aria-label="Token" />, false],
		['of a field with a Message and no control', <Message key="f" name="token" />, false],
		['after a reset of the handler', null, true],
	])('keeps the alert at a write %s', async (_, field, reset) => {
		const written = deferred<void>()

		let attempts = 0

		const { container } = renderUI(
			<Form
				defaultValues={{ token: '' }}
				onSubmit={async (_values, helpers) => {
					attempts += 1

					if (attempts === 1) return { formError: 'Not saved.' }

					if (reset) helpers.reset()

					helpers.setFormError('Not saved.')

					await written.promise

					helpers.setErrors({ token: 'Expired.' })

					return new Promise(() => {})
				}}
			>
				<FormError />
				{field}
			</Form>,
		)

		await submit(container)

		await submit(container)

		const second = alert()

		expect(second).toHaveTextContent('Not saved.')

		await act(async () => written.resolve())

		expect(alert()).toBe(second)
	})

	it('speaks the same issue again when it is written after a failed submit', async () => {
		function Expire() {
			const actions = useFormActions()

			return (
				<button type="button" onClick={() => actions?.setErrors(refusal.fieldErrors)}>
					Expire
				</button>
			)
		}

		const { container } = renderInvite(<Expire />)

		await submit(container)

		const first = alert()

		fireEvent.click(screen.getByRole('button'))

		expect(alert()).toHaveTextContent('The invite expired.')

		expect(alert()).not.toBe(first)
	})

	it('speaks the issue of a rule again for each refusal', async () => {
		const { container } = renderUI(
			<Form defaultValues={{ token: '' }} validate={{ token: () => 'No invite.' }}>
				<FormError />
			</Form>,
		)

		await submit(container)

		const first = alert()

		expect(first).toHaveTextContent('No invite.')

		await submit(container)

		expect(alert()).not.toBe(first)
	})

	it.each<[string, ReactNode]>([
		['control', <Input key="f" name="token" aria-label="Token" />],
		['FileUploadInput with no Field', <FileUploadInput key="f" name="token" />],
		['Message with no control', <Message key="f" name="token" />],
	])('leaves the issue to a %s of the field', async (_, field) => {
		const { container, show } = renderInvite(field)

		await submit(container)

		expect(bySlot(container, 'form-error')).toBeNull()

		show()

		expect(alert()).toHaveTextContent('The invite expired.')
	})

	it('moves the focus of a refused submit to a FileUploadInput with no Field', async () => {
		const { container } = renderInvite(<FileUploadInput name="token" />)

		await submit(container)

		expect(getSlot(container, 'control-frame')).toContainElement(
			document.activeElement as HTMLElement,
		)
	})

	it('lists the issue of the whole form first', async () => {
		const { container } = renderInvite(undefined, () => ({ ...refusal, formError: 'Not saved.' }))

		await submit(container)

		expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
			'Not saved.',
			'The invite expired.',
		])
	})

	it('shows no issue of a hidden field before a submit fails', () => {
		function SetIssue() {
			const actions = useFormActions()

			return (
				<button type="button" onClick={() => actions?.setErrors({ token: 'Expired.' })}>
					Set
				</button>
			)
		}

		renderInvite(<SetIssue />)

		fireEvent.click(screen.getByRole('button'))

		expect(alert()).toBeNull()
	})
})
