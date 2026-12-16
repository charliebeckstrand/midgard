import { act, renderHook } from '@testing-library/react'
import { Activity } from 'react'
import { describe, expect, onTestFinished, vi } from 'vitest'
import type { FormSchema } from '../../modules/form'
import {
	Form,
	schemaResolver,
	useFormActions,
	useFormField,
	useFormStatus,
} from '../../modules/form'
import { deferred, fireEvent, getSlot, renderUI, screen } from '../helpers'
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

	it('restarts the wait of a debounced check when a change of another field validates it', async ({
		clock,
	}) => {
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

		// The first wait ends here, but the change of `email` started a new one.
		await clock.advance(200)

		expect(validate).not.toHaveBeenCalled()

		await clock.advance(100)

		expect(validate).toHaveBeenCalledOnce()

		expect(validate).toHaveBeenCalledWith('ada', { name: 'ada', email: 'ada@example.com' })

		expect(result.current.status?.validating).toBe(false)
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
