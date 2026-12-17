import { act, renderHook } from '@testing-library/react'
import { Activity } from 'react'
import { describe, expect, onTestFinished, vi } from 'vitest'
import { Field, Label, Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import { Radio, RadioGroup } from '../../components/radio'
import type { FormSchema } from '../../modules/form'
import {
	Form,
	schemaResolver,
	useFormActions,
	useFormField,
	useFormStatus,
} from '../../modules/form'
import {
	deferred,
	expectAnnouncement,
	fireEvent,
	flushAnnouncer,
	getSlot,
	liveRegion,
	renderUI,
	screen,
} from '../helpers'
import { it } from '../helpers/fake-clock'
import { makeFormWrapper } from '../helpers/form-wrapper'

type Values = { name: string; email: string }

const defaultValues: Values = { name: '', email: '' }

/** Renders the hooks of one field and of the form in a `Form` with `validate`. */
function renderFieldHooks(
	props: Omit<Parameters<typeof makeFormWrapper<Values>>[0], 'defaultValues'>,
) {
	return renderHook(
		() => ({
			name: useFormField('name'),
			email: useFormField('email'),
			status: useFormStatus(),
			group: useFormStatus(['email']),
			both: useFormStatus(['name', 'email']),
			actions: useFormActions(),
		}),
		{ wrapper: makeFormWrapper<Values>({ defaultValues, validateOn: 'change', ...props }) },
	)
}

/** Renders the `validating` and `submitting` flags of the form. */
function StatusProbe() {
	const status = useFormStatus()

	return (
		<output data-testid="status" data-validating={status?.validating}>
			{String(status?.submitting)}
		</output>
	)
}

/** Submits the form in `container` inside an async `act`. */
async function submit(container: HTMLElement) {
	await act(async () => {
		fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
	})
}

describe('Form async validation', () => {
	it('marks a field validating until its promise lands, and keeps the last issues meanwhile', async () => {
		const checks = [deferred<string | undefined>(), deferred<string | undefined>()]

		const validate = vi.fn((_value: string) => checks[validate.mock.calls.length - 1]?.promise)

		const { result } = renderFieldHooks({ validate: { name: validate } })

		act(() => {
			result.current.actions?.setValue('name', 'ada')
		})

		expect(result.current.name?.validating).toBe(true)

		expect(result.current.status?.validating).toBe(true)

		// Another field, and a group without the field, do not wait.
		expect(result.current.email?.validating).toBe(false)

		expect(result.current.group?.validating).toBe(false)

		expect(result.current.both?.validating).toBe(true)

		await act(async () => {
			checks[0]?.resolve('Taken.')
		})

		expect(result.current.name).toMatchObject({ validating: false, errors: ['Taken.'] })

		act(() => {
			result.current.actions?.setValue('name', 'ada2')
		})

		expect(result.current.name).toMatchObject({ validating: true, errors: ['Taken.'] })

		await act(async () => {
			checks[1]?.resolve(undefined)
		})

		expect(result.current.name).toMatchObject({ validating: false, errors: undefined })

		expect(result.current.status?.valid).toBe(true)
	})

	it('drops the result of a check that a later value replaced', async () => {
		const first = deferred<string | undefined>()

		const second = deferred<string | undefined>()

		const validate = vi.fn((value: string) => (value === 'a' ? first.promise : second.promise))

		const { result } = renderFieldHooks({ validate: { name: validate } })

		act(() => {
			result.current.actions?.setValue('name', 'a')
		})

		act(() => {
			result.current.actions?.setValue('name', 'ab')
		})

		await act(async () => {
			second.resolve(undefined)
		})

		await act(async () => {
			first.resolve('Taken.')
		})

		expect(result.current.name).toMatchObject({ validating: false, errors: undefined })
	})

	it('runs a debounced validator once, after the last change of its field', async ({ clock }) => {
		const validate = vi.fn(async (value: string) => (value === 'ada' ? 'Taken.' : undefined))

		const { result } = renderFieldHooks({ validate: { name: { validate, debounce: 300 } } })

		for (const value of ['a', 'ad', 'ada']) {
			act(() => {
				result.current.actions?.setValue('name', value)
			})

			await clock.advance(200)
		}

		// Each change came before the wait ended, so no call ran yet.
		expect(validate).not.toHaveBeenCalled()

		expect(result.current.name?.validating).toBe(true)

		await clock.advance(100)

		expect(validate).toHaveBeenCalledOnce()

		expect(validate).toHaveBeenCalledWith('ada', { name: 'ada', email: '' })

		expect(result.current.name).toMatchObject({ validating: false, errors: ['Taken.'] })
	})

	it('keeps the wait of a debounced check when another field changes', async ({ clock }) => {
		const validate = vi.fn(async () => undefined)

		const { result } = renderFieldHooks({
			validate: { name: { validate, debounce: 300 }, email: async () => undefined },
		})

		act(() => {
			result.current.actions?.setValue('name', 'ada')
		})

		await clock.advance(100)

		act(() => {
			result.current.actions?.setValue('email', 'ada@example.com')
		})

		await clock.advance(200)

		// The change of `email` did not start a new wait, and the check reads the
		// values of the change of its own field.
		expect(validate).toHaveBeenCalledOnce()

		expect(validate).toHaveBeenCalledWith('ada', { name: 'ada', email: '' })

		await clock.advance(300)

		expect(validate).toHaveBeenCalledOnce()

		expect(result.current.status?.validating).toBe(false)
	})

	it('runs a validator that waited only on a change of its own field', async () => {
		const name = vi.fn(async (value: string) => (value === 'ada' ? 'Taken.' : undefined))

		const email = vi.fn((_value: string, values: Values) =>
			values.name === values.email ? 'Use another email.' : undefined,
		)

		const { result } = renderFieldHooks({ validate: { name, email } })

		await act(async () => {
			result.current.actions?.setValue('name', 'ada')
		})

		await act(async () => {
			result.current.actions?.setValue('email', 'a')

			result.current.actions?.setValue('email', 'ad')

			result.current.actions?.setValue('email', 'ada')
		})

		expect(name).toHaveBeenCalledOnce()

		expect(result.current.name).toMatchObject({ validating: false, errors: ['Taken.'] })

		// A sync rule keeps its run on a change of another field.
		await act(async () => {
			result.current.actions?.setValue('name', 'bo')
		})

		expect(email).toHaveBeenLastCalledWith('ada', { name: 'bo', email: 'ada' })

		expect(result.current.email?.errors).toBeUndefined()

		expect(name).toHaveBeenCalledTimes(2)
	})

	it('runs a validator on a change of another field until a run of it waits', async () => {
		const name = vi.fn((value: string) => (value ? Promise.resolve(undefined) : 'Enter a name.'))

		const { result } = renderFieldHooks({ validate: { name, email: () => undefined } })

		act(() => {
			result.current.actions?.setValue('name', '')
		})

		act(() => {
			result.current.actions?.setValue('email', 'a')
		})

		expect(name).toHaveBeenCalledTimes(2)

		await act(async () => {
			result.current.actions?.setValue('name', 'ada')
		})

		act(() => {
			result.current.actions?.setValue('email', 'ad')
		})

		expect(name).toHaveBeenCalledTimes(3)
	})

	it('runs a validator on a change of another field again once a run of it gives a result at once', async () => {
		const name = vi.fn((value: string) => (value ? Promise.resolve(undefined) : 'Enter a name.'))

		const { result } = renderFieldHooks({ validate: { name, email: () => undefined } })

		await act(async () => {
			result.current.actions?.setValue('name', 'ada')
		})

		act(() => {
			result.current.actions?.setValue('name', '')
		})

		act(() => {
			result.current.actions?.setValue('email', 'a')
		})

		expect(name).toHaveBeenCalledTimes(3)
	})

	it('runs a validator that waited only on a change of its own field in the touched mode', async () => {
		const name = vi.fn(async () => undefined)

		const { result } = renderFieldHooks({
			validate: { name, email: () => undefined },
			validateOn: 'touched',
		})

		await act(async () => {
			result.current.actions?.setTouched('name')
		})

		act(() => {
			result.current.actions?.setValue('email', 'a')
		})

		expect(name).toHaveBeenCalledOnce()

		await act(async () => {
			result.current.actions?.setValue('name', 'ada')
		})

		expect(name).toHaveBeenCalledTimes(2)
	})

	it('runs a validator that waited on a submit only on a change of its own field', async () => {
		const name = vi.fn(async () => undefined)

		const { result } = renderFieldHooks({
			validate: { name, email: () => undefined },
			onSubmit: () => undefined,
		})

		await submit(document.body)

		expect(name).toHaveBeenCalledOnce()

		act(() => {
			result.current.actions?.setValue('email', 'a')
		})

		expect(name).toHaveBeenCalledOnce()
	})

	it('runs a validator that waited on a refused submit only on a change of its own field', async () => {
		const name = vi.fn(async () => undefined)

		const { result } = renderFieldHooks({
			validate: { name, email: (value) => (value ? undefined : 'Enter an email.') },
			onSubmit: () => undefined,
		})

		await submit(document.body)

		expect(result.current.email?.errors).toEqual(['Enter an email.'])

		act(() => {
			result.current.actions?.setValue('email', 'a')
		})

		expect(name).toHaveBeenCalledOnce()
	})

	it('runs no validator of a field with an external issue on a change of another field', () => {
		const name = vi.fn(async () => undefined)

		const { result } = renderFieldHooks({ validate: { name, email: () => undefined } })

		act(() => {
			result.current.actions?.setErrors({ name: 'Taken on the server.' })
		})

		act(() => {
			result.current.actions?.setValue('email', 'a')
		})

		expect(name).not.toHaveBeenCalled()

		expect(result.current.name?.errors).toEqual(['Taken on the server.'])
	})

	it('runs a validator that waited only for its own field beside the validators of a schema', async () => {
		const schema = {
			'~standard': { version: 1, vendor: 'test', validate: (value: unknown) => ({ value }) },
		} satisfies FormSchema

		const name = vi.fn(async () => undefined)

		const { result } = renderFieldHooks({
			validate: { ...schemaResolver(schema, defaultValues), name },
		})

		await act(async () => {
			result.current.actions?.setValue('name', 'ada')
		})

		act(() => {
			result.current.actions?.setValue('email', 'a')
		})

		expect(name).toHaveBeenCalledOnce()
	})

	it('runs each field of an async schema again on a change of another field', async () => {
		type Passwords = { password: string; confirm: string }

		const schema = {
			'~standard': {
				version: 1,
				vendor: 'test',
				validate: async (value: unknown) => {
					const { password, confirm } = value as Passwords

					return password === confirm
						? { value }
						: { issues: [{ message: 'Match the password.', path: ['confirm'] }] }
				},
			},
		} satisfies FormSchema

		const defaults: Passwords = { password: '', confirm: '' }

		const { result } = renderHook(
			() => ({ confirm: useFormField('confirm'), actions: useFormActions() }),
			{
				wrapper: makeFormWrapper<Passwords>({
					defaultValues: defaults,
					validateOn: 'change',
					validate: schemaResolver(schema, defaults),
				}),
			},
		)

		await act(async () => {
			result.current.actions?.setValue('confirm', 'secret')
		})

		expect(result.current.confirm?.errors).toEqual(['Match the password.'])

		await act(async () => {
			result.current.actions?.setValue('password', 'secret')
		})

		expect(result.current.confirm?.errors).toBeUndefined()
	})

	it('keeps the issues of a field whose check rejects, and ends the check', async () => {
		const check = deferred<string | undefined>()

		const validate = vi.fn((value: string) => (value === 'a' ? 'Too short.' : check.promise))

		const { result } = renderFieldHooks({ validate: { name: validate } })

		act(() => {
			result.current.actions?.setValue('name', 'a')
		})

		act(() => {
			result.current.actions?.setValue('name', 'ab')
		})

		const rejection = new Error('offline')

		const unhandled = vi.fn()

		process.on('unhandledRejection', unhandled)

		onTestFinished(() => {
			process.off('unhandledRejection', unhandled)
		})

		await act(async () => {
			check.reject(rejection)
		})

		// Node reports an unhandled rejection after the microtasks of the task.
		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(result.current.name).toMatchObject({ validating: false, errors: ['Too short.'] })

		// The rejection goes on, so the console shows it.
		expect(unhandled).toHaveBeenCalledWith(rejection, expect.anything())
	})

	it('lets an external issue replace the result of a check in flight', async () => {
		const check = deferred<string | undefined>()

		const { result } = renderFieldHooks({ validate: { name: () => check.promise } })

		act(() => {
			result.current.actions?.setValue('name', 'a')
		})

		act(() => {
			result.current.actions?.setErrors({ name: 'Taken on the server.' })
		})

		await act(async () => {
			check.resolve(undefined)
		})

		expect(result.current.name).toMatchObject({
			validating: false,
			errors: ['Taken on the server.'],
		})
	})

	it('waits for each validator on submit, and refuses on a late issue', async () => {
		const check = deferred<string | undefined>()

		const onSubmit = vi.fn()

		const onInvalidSubmit = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={defaultValues}
				validate={{ name: { validate: () => check.promise, debounce: 300 } }}
				onSubmit={onSubmit}
				onInvalidSubmit={onInvalidSubmit}
			>
				<StatusProbe />
			</Form>,
		)

		await submit(container)

		// The submit holds the lock while it waits, with no debounce.
		expect(screen.getByTestId('status').textContent).toBe('true')

		await act(async () => {
			check.resolve('Taken.')
		})

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onInvalidSubmit).toHaveBeenCalledWith({ name: ['Taken.'] }, null)

		expect(screen.getByTestId('status').textContent).toBe('false')
	})

	it('waits for each validator on submit, and gives onSubmit the values when they pass', async () => {
		const check = deferred<string | undefined>()

		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ ...defaultValues, name: 'ada' }}
				validate={{ name: () => check.promise }}
				onSubmit={onSubmit}
			>
				<StatusProbe />
			</Form>,
		)

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		await act(async () => {
			check.resolve(undefined)
		})

		expect(onSubmit).toHaveBeenCalledWith({ name: 'ada', email: '' }, expect.anything())
	})

	it('settles and unlocks a form with no onSubmit after its validation waits', async () => {
		const check = deferred<string | undefined>()

		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={defaultValues}
				validate={{ name: () => check.promise }}
				onSettled={onSettled}
			>
				<StatusProbe />
			</Form>,
		)

		await submit(container)

		expect(screen.getByTestId('status').textContent).toBe('true')

		await act(async () => {
			check.resolve(undefined)
		})

		expect(onSettled).toHaveBeenCalledWith({ ok: true, values: defaultValues })

		expect(screen.getByTestId('status').textContent).toBe('false')
	})

	it('settles a submit whose validator rejects as a failure', async () => {
		const error = new Error('offline')

		const onSubmit = vi.fn()

		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={defaultValues}
				validate={{ name: () => Promise.reject(error) }}
				onSubmit={onSubmit}
				onSettled={onSettled}
			>
				<StatusProbe />
			</Form>,
		)

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onSettled).toHaveBeenCalledWith({ ok: false, error })

		expect(screen.getByTestId('status').textContent).toBe('false')
	})

	it('starts a field check again when <Activity> shows the form again', async () => {
		const check = deferred<string | undefined>()

		let setName: ((value: string) => void) | undefined

		function NameProbe() {
			const field = useFormField('name')

			setName = (value) => field?.setValue(value)

			return (
				<output data-testid="name" data-validating={field?.validating}>
					{field?.errors?.[0]}
				</output>
			)
		}

		function Host({ mode }: { mode: 'visible' | 'hidden' }) {
			return (
				<Activity mode={mode}>
					<Form
						defaultValues={defaultValues}
						validateOn="change"
						validate={{ name: () => check.promise }}
					>
						<NameProbe />
					</Form>
				</Activity>
			)
		}

		const { rerender } = renderUI(<Host mode="visible" />)

		act(() => {
			setName?.('ada')
		})

		await act(async () => {
			rerender(<Host mode="hidden" />)
		})

		await act(async () => {
			rerender(<Host mode="visible" />)
		})

		await act(async () => {
			check.resolve('Taken.')
		})

		expect(screen.getByTestId('name')).toHaveTextContent('Taken.')

		expect(screen.getByTestId('name')).not.toHaveAttribute('data-validating', 'true')
	})

	it('reports nothing for a validator that rejects after <Activity> hid its submit', async () => {
		const check = deferred<string | undefined>()

		const onSettled = vi.fn()

		function Host({ mode }: { mode: 'visible' | 'hidden' }) {
			return (
				<Activity mode={mode}>
					<Form
						defaultValues={defaultValues}
						validate={{ name: () => check.promise }}
						onSettled={onSettled}
					>
						<StatusProbe />
					</Form>
				</Activity>
			)
		}

		const { container, rerender } = renderUI(<Host mode="visible" />)

		await submit(container)

		await act(async () => {
			rerender(<Host mode="hidden" />)
		})

		await act(async () => {
			check.reject(new Error('offline'))
		})

		expect(onSettled).not.toHaveBeenCalled()
	})

	it('drops a submit that <Activity> hid while its validation waited', async () => {
		const check = deferred<string | undefined>()

		const onSubmit = vi.fn()

		function Host({ mode }: { mode: 'visible' | 'hidden' }) {
			return (
				<Activity mode={mode}>
					<Form
						defaultValues={defaultValues}
						validate={{ name: () => check.promise }}
						onSubmit={onSubmit}
					>
						<StatusProbe />
					</Form>
				</Activity>
			)
		}

		const { container, rerender } = renderUI(<Host mode="visible" />)

		await submit(container)

		await act(async () => {
			rerender(<Host mode="hidden" />)
		})

		await act(async () => {
			check.resolve(undefined)
		})

		await act(async () => {
			rerender(<Host mode="visible" />)
		})

		expect(onSubmit).not.toHaveBeenCalled()

		expect(screen.getByTestId('status').textContent).toBe('false')
	})

	it('waits for a schema that validates asynchronously, and gives onSubmit its output', async () => {
		const schema = {
			'~standard': {
				version: 1,
				vendor: 'test',
				validate: async (value: unknown) => ({
					value: { ...(value as Values), name: (value as Values).name.trim() },
				}),
			},
		} satisfies FormSchema

		const values = { ...defaultValues, name: ' Ada ' }

		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={values} validate={schemaResolver(schema, values)} onSubmit={onSubmit}>
				<StatusProbe />
			</Form>,
		)

		await submit(container)

		expect(onSubmit).toHaveBeenCalledWith({ ...values, name: 'Ada' }, expect.anything())
	})
})

describe('Form async validation announcements', () => {
	/** Renders a form with a `name` field whose validator gives the next check. */
	function renderNameField(checks: ReturnType<typeof deferred<string | undefined>>[]) {
		const validate = vi.fn(() => checks[validate.mock.calls.length - 1]?.promise)

		renderUI(
			<Form defaultValues={defaultValues} validateOn="change" validate={{ name: validate }}>
				<Field>
					<Label>Name</Label>
					<Input name="name" />
					<Message name="name" />
				</Field>
				<Field>
					<Label>Email</Label>
					<Input name="email" />
				</Field>
			</Form>,
		)

		return {
			name: screen.getByLabelText('Name'),
			email: screen.getByLabelText('Email'),
		}
	}

	it('announces the new first issue of a check that settles in the focused field', async () => {
		const checks = [deferred<string | undefined>()]

		const { name } = renderNameField(checks)

		act(() => name.focus())

		fireEvent.change(name, { target: { value: 'ada' } })

		await act(async () => {
			checks[0]?.resolve('Taken.')
		})

		await expectAnnouncement('Taken.')
	})

	it('announces nothing for a check that passes, or that settles outside the focus', async () => {
		const checks = [deferred<string | undefined>(), deferred<string | undefined>()]

		const { name, email } = renderNameField(checks)

		act(() => name.focus())

		fireEvent.change(name, { target: { value: 'ada' } })

		await act(async () => {
			checks[0]?.resolve(undefined)
		})

		fireEvent.change(name, { target: { value: 'adam' } })

		act(() => email.focus())

		await act(async () => {
			checks[1]?.resolve('Taken.')
		})

		await flushAnnouncer()

		expect(liveRegion()?.textContent ?? '').toBe('')

		expect(name).toHaveAttribute('aria-invalid', 'true')
	})

	it('announces an issue one time while the next checks keep it', async () => {
		const checks = [deferred<string | undefined>(), deferred<string | undefined>()]

		const { name } = renderNameField(checks)

		act(() => name.focus())

		fireEvent.change(name, { target: { value: 'ada' } })

		await act(async () => {
			checks[0]?.resolve('Taken.')
		})

		await expectAnnouncement('Taken.')

		await flushAnnouncer()

		const region = liveRegion() as HTMLElement

		const write = vi.fn()

		new MutationObserver(write).observe(region, {
			childList: true,
			characterData: true,
			subtree: true,
		})

		fireEvent.change(name, { target: { value: 'adam' } })

		await act(async () => {
			checks[1]?.resolve('Taken.')
		})

		await flushAnnouncer()

		expect(write).not.toHaveBeenCalled()
	})

	it('announces the issue of a group control while a control in it has the focus', async () => {
		const check = deferred<string | undefined>()

		renderUI(
			<Form
				defaultValues={{ plan: '' }}
				validateOn="change"
				validate={{ plan: () => check.promise }}
			>
				<Field>
					<Label>Plan</Label>
					<RadioGroup name="plan">
						<Radio value="free" aria-label="Free" />
						<Radio value="pro" aria-label="Pro" />
					</RadioGroup>
					<Message name="plan" />
				</Field>
			</Form>,
		)

		const pro = screen.getByLabelText('Pro')

		act(() => pro.focus())

		fireEvent.click(pro)

		await act(async () => {
			check.resolve('Pick another plan.')
		})

		await expectAnnouncement('Pick another plan.')
	})
})
