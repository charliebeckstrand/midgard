import { act, renderHook } from '@testing-library/react'
import { Activity, StrictMode } from 'react'
import { describe, expect, vi } from 'vitest'
import { Field, Label, Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import { Radio, RadioGroup } from '../../components/radio'
import type { FormProps, FormSchema } from '../../modules/form'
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

type Answer = string | undefined

const defaultValues: Values = { name: '', email: '' }

/** Renders the hooks of each field and of the form in a `Form` with `props`. */
function renderFieldHooks(props: Partial<Omit<FormProps<Values>, 'children'>>) {
	return renderHook(
		() => ({
			name: useFormField('name'),
			email: useFormField('email'),
			status: useFormStatus(),
			group: useFormStatus(['email']),
			actions: useFormActions(),
		}),
		{ wrapper: makeFormWrapper<Values>({ defaultValues, validateOn: 'change', ...props }) },
	)
}

type FieldHooks = ReturnType<typeof renderFieldHooks>['result']

/** Writes a field, and lets each answer that is ready land. */
async function write(result: FieldHooks, name: keyof Values, value: string) {
	await act(async () => {
		result.current.actions?.setValue(name, value)
	})
}

/** Submits the form of the document, and lets each answer that is ready land. */
async function submit() {
	await act(async () => {
		fireEvent.submit(getSlot<HTMLFormElement>(document.body, 'form'))
	})
}

/** A promise that never settles. */
function never() {
	return new Promise<Answer>(() => {})
}

/** A schema that gives one issue about `name` while its value is short. */
const shortNameSchema = {
	'~standard': {
		version: 1,
		vendor: 'test',
		validate: (value: unknown) =>
			(value as Values).name.length < 3
				? { issues: [{ message: 'Too short.', path: ['name'] }] }
				: { value },
	},
} satisfies FormSchema

describe('Form checks', () => {
	it('gives the issue of the rule at once, and asks after the debounce', async ({ clock }) => {
		const ask = vi.fn(async (value: string) => (value === 'ada' ? 'Taken.' : undefined))

		const { result } = renderFieldHooks({
			validate: { name: (value) => (value ? undefined : 'Enter a name.') },
			checks: { name: { ask, debounce: 300 } },
		})

		await write(result, 'name', '')

		expect(result.current.name).toMatchObject({ errors: ['Enter a name.'], validating: false })

		for (const value of ['a', 'ad', 'ada']) {
			await write(result, 'name', value)

			await clock.advance(200)
		}

		// Each change came before the wait ended, so the form asked nothing yet.
		expect(ask).not.toHaveBeenCalled()

		expect(result.current.name).toMatchObject({ errors: undefined, validating: true })

		await clock.advance(100)

		expect(ask).toHaveBeenCalledExactlyOnceWith('ada', expect.any(AbortSignal))

		expect(result.current.name).toMatchObject({ errors: ['Taken.'], validating: false })
	})

	it('waits 400 ms when the check sets no debounce', async ({ clock }) => {
		const ask = vi.fn(async () => undefined)

		const { result } = renderFieldHooks({ checks: { name: { ask } } })

		await write(result, 'name', 'ada')

		await clock.advance(399)

		expect(ask).not.toHaveBeenCalled()

		await clock.advance(1)

		expect(ask).toHaveBeenCalledOnce()
	})

	it('asks with no debounce on the first blur', async () => {
		const ask = vi.fn(async () => 'Taken.')

		const { result } = renderFieldHooks({
			validateOn: 'touched',
			checks: { name: { ask, debounce: 300 } },
		})

		await write(result, 'name', 'ada')

		expect(result.current.name?.validating).toBe(false)

		await act(async () => {
			result.current.actions?.setTouched('name')
		})

		expect(ask).toHaveBeenCalledOnce()

		expect(result.current.name?.errors).toEqual(['Taken.'])
	})

	it('marks only the field that waits, and each status that reads it', async () => {
		const { result } = renderFieldHooks({ checks: { name: { ask: never, debounce: 0 } } })

		await write(result, 'name', 'ada')

		expect(result.current.name?.validating).toBe(true)

		expect(result.current.status?.validating).toBe(true)

		expect(result.current.email?.validating).toBe(false)

		expect(result.current.group?.validating).toBe(false)
	})

	it('clears the answer when the question changes', async () => {
		const ask = (value: string) => (value === 'ada' ? Promise.resolve('Taken.') : never())

		const { result } = renderFieldHooks({ checks: { name: { ask, debounce: 0 } } })

		await write(result, 'name', 'ada')

		expect(result.current.name?.errors).toEqual(['Taken.'])

		await write(result, 'name', 'adam')

		expect(result.current.name).toMatchObject({ errors: undefined, validating: true })
	})

	it('aborts a question that a later one replaced, and drops its answer', async () => {
		const answers = [deferred<Answer>(), deferred<Answer>()]

		const signals: AbortSignal[] = []

		const ask = (_value: string, signal: AbortSignal) =>
			(answers[signals.push(signal) - 1] as (typeof answers)[number]).promise

		const { result } = renderFieldHooks({ checks: { name: { ask, debounce: 0 } } })

		await write(result, 'name', 'a')

		await write(result, 'name', 'ab')

		expect(signals.map((signal) => signal.aborted)).toEqual([true, false])

		await act(async () => {
			answers[0]?.resolve('Taken.')

			answers[1]?.resolve(undefined)
		})

		expect(result.current.name).toMatchObject({ errors: undefined, validating: false })
	})

	it('holds the answer while the value to ask about stays the same', async () => {
		const ask = vi.fn(async () => 'Taken.')

		const about = (value: string, values: Values) =>
			values.email === 'skip' ? undefined : value.trim()

		const { result } = renderFieldHooks({ checks: { name: { ask, about, debounce: 0 } } })

		await write(result, 'name', 'ada')

		await write(result, 'name', 'ada ')

		await write(result, 'email', 'a')

		expect(ask).toHaveBeenCalledExactlyOnceWith('ada', expect.any(AbortSignal))

		expect(result.current.name?.errors).toEqual(['Taken.'])

		// No value to ask about: the form asks nothing, and drops the answer.
		await write(result, 'email', 'skip')

		expect(ask).toHaveBeenCalledOnce()

		expect(result.current.name).toMatchObject({ errors: undefined, validating: false })
	})

	it('asks the newest check of the prop', async () => {
		const older = vi.fn(async () => undefined)

		const newer = vi.fn(async () => undefined)

		const Host = ({ ask }: { ask: () => Promise<Answer> }) => (
			<Form
				defaultValues={defaultValues}
				validateOn="change"
				checks={{ name: { ask, debounce: 0 } }}
			>
				<Input name="name" aria-label="Name" />
			</Form>
		)

		const { rerender } = renderUI(<Host ask={older} />)

		rerender(<Host ask={newer} />)

		await act(async () => {
			fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'ada' } })
		})

		expect(older).not.toHaveBeenCalled()

		expect(newer).toHaveBeenCalledOnce()
	})

	it('lets an external issue replace the answer of a check in flight', async () => {
		const answer = deferred<Answer>()

		const { result } = renderFieldHooks({
			checks: { name: { ask: () => answer.promise, debounce: 0 } },
		})

		await write(result, 'name', 'ada')

		act(() => {
			result.current.actions?.setErrors({ name: 'Refused.' })
		})

		await act(async () => {
			answer.resolve(undefined)
		})

		expect(result.current.name).toMatchObject({ errors: ['Refused.'], validating: false })
	})

	it('reports a check that rejects, and shows no issue', async () => {
		const reportError = vi.fn()

		vi.stubGlobal('reportError', reportError)

		const error = new Error('offline')

		const { result } = renderFieldHooks({
			checks: { name: { ask: () => Promise.reject(error), debounce: 0 } },
		})

		await write(result, 'name', 'ada')

		expect(reportError).toHaveBeenCalledExactlyOnceWith(error)

		expect(result.current.name).toMatchObject({ errors: undefined, validating: false })
	})

	it('reports nothing for a check that rejects because the form aborted it', async () => {
		const reportError = vi.fn()

		vi.stubGlobal('reportError', reportError)

		const ask = (_value: string, signal: AbortSignal) =>
			new Promise<Answer>((_resolve, reject) => {
				signal.addEventListener('abort', () => reject(signal.reason))
			})

		const { result } = renderFieldHooks({ checks: { name: { ask, debounce: 0 } } })

		await write(result, 'name', 'a')

		await write(result, 'name', 'ab')

		expect(reportError).not.toHaveBeenCalled()

		expect(result.current.name?.validating).toBe(true)
	})

	it('asks one time in StrictMode, and again when <Activity> shows the form', async () => {
		const signals: AbortSignal[] = []

		const ask = (_value: string, signal: AbortSignal) => {
			signals.push(signal)

			return never()
		}

		function Host({ mode }: { mode: 'visible' | 'hidden' }) {
			return (
				<StrictMode>
					<Activity mode={mode}>
						<Form
							defaultValues={defaultValues}
							validateOn="change"
							checks={{ name: { ask, debounce: 0 } }}
						>
							<Input name="name" aria-label="Name" />
						</Form>
					</Activity>
				</StrictMode>
			)
		}

		const { rerender } = renderUI(<Host mode="visible" />)

		await act(async () => {
			fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'ada' } })
		})

		expect(signals).toHaveLength(1)

		await act(async () => {
			rerender(<Host mode="hidden" />)
		})

		expect(signals[0]?.aborted).toBe(true)

		await act(async () => {
			rerender(<Host mode="visible" />)
		})

		expect(signals.filter((signal) => !signal.aborted)).toHaveLength(1)
	})

	it('drops a check whose question changes with new controlled values, and keeps the others', async () => {
		const signals: Record<string, AbortSignal> = {}

		const ask = (value: string, signal: AbortSignal) => {
			signals[value] = signal

			return never()
		}

		const checks = { name: { ask, debounce: 0 }, email: { ask, debounce: 0 } }

		const Host = ({ values }: { values: Values }) => (
			<Form defaultValues={defaultValues} values={values} validateOn="change" checks={checks}>
				<Input name="name" aria-label="Name" />
				<Input name="email" aria-label="Email" />
			</Form>
		)

		const { rerender } = renderUI(<Host values={defaultValues} />)

		await act(async () => {
			fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'ada' } })

			fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.c' } })
		})

		await act(async () => {
			rerender(<Host values={{ name: 'grace', email: 'a@b.c' }} />)
		})

		expect(signals.ada?.aborted).toBe(true)

		expect(signals['a@b.c']?.aborted).toBe(false)
	})
})

describe('Form checks on a submit', () => {
	it('joins a check in flight, and does not ask an answered question again', async () => {
		const answer = deferred<Answer>()

		const ask = vi.fn(() => answer.promise)

		const onSubmit = vi.fn()

		const { result } = renderFieldHooks({ checks: { name: { ask, debounce: 300 } }, onSubmit })

		await write(result, 'name', 'ada')

		// The submit ends the debounce, and holds the lock while it waits.
		await submit()

		expect(ask).toHaveBeenCalledOnce()

		expect(result.current.status).toMatchObject({ submitting: true, validating: true })

		expect(onSubmit).not.toHaveBeenCalled()

		await act(async () => {
			answer.resolve(undefined)
		})

		expect(onSubmit).toHaveBeenCalledWith({ name: 'ada', email: '' }, expect.anything())

		await submit()

		expect(onSubmit).toHaveBeenCalledTimes(2)

		expect(ask).toHaveBeenCalledOnce()

		expect(result.current.status?.submitting).toBe(false)
	})

	it('refuses on a late issue, reports it, and focuses its control', async () => {
		const onSubmit = vi.fn()

		const onInvalidSubmit = vi.fn()

		renderUI(
			<Form
				defaultValues={{ name: 'ada' }}
				checks={{ name: { ask: async () => 'Taken.' } }}
				onSubmit={onSubmit}
				onInvalidSubmit={onInvalidSubmit}
			>
				<Field>
					<Label>Name</Label>
					<Input name="name" />
				</Field>
			</Form>,
		)

		await submit()

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith({ name: ['Taken.'] }, null)

		const input = screen.getByLabelText('Name')

		expect(input).toHaveFocus()

		expect(input).toHaveAttribute('aria-invalid', 'true')
	})

	it('refuses at once on the issue of a rule, and still shows the answer of another field', async () => {
		const answer = deferred<Answer>()

		const onInvalidSubmit = vi.fn()

		const { result } = renderFieldHooks({
			validate: { email: () => 'Enter an email.' },
			checks: { name: { ask: () => answer.promise } },
			onInvalidSubmit,
		})

		await submit()

		expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith({ email: ['Enter an email.'] }, null)

		expect(result.current.status?.submitting).toBe(false)

		await act(async () => {
			answer.resolve('Taken.')
		})

		expect(result.current.name?.errors).toEqual(['Taken.'])
	})

	it('settles and unlocks a form with no onSubmit', async () => {
		const answer = deferred<Answer>()

		const onSettled = vi.fn()

		const { result } = renderFieldHooks({
			checks: { name: { ask: () => answer.promise } },
			onSettled,
		})

		await submit()

		expect(result.current.status?.submitting).toBe(true)

		await act(async () => {
			answer.resolve(undefined)
		})

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: true, values: defaultValues })

		expect(result.current.status?.submitting).toBe(false)
	})

	it('asks a failed question again, and refuses on its issue', async () => {
		vi.stubGlobal('reportError', vi.fn())

		const ask = vi
			.fn<() => Promise<Answer>>()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValue('Taken.')

		const onSubmit = vi.fn()

		const { result } = renderFieldHooks({ checks: { name: { ask, debounce: 0 } }, onSubmit })

		await write(result, 'name', 'ada')

		await submit()

		expect(ask).toHaveBeenCalledTimes(2)

		expect(onSubmit).not.toHaveBeenCalled()

		expect(result.current.name?.errors).toEqual(['Taken.'])
	})

	it('does not refuse for a check that fails', async () => {
		vi.stubGlobal('reportError', vi.fn())

		const onSubmit = vi.fn()

		renderFieldHooks({
			checks: { name: { ask: () => Promise.reject(new Error('offline')) } },
			onSubmit,
		})

		await submit()

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('aborts a check with no answer in 10 seconds, and does not refuse for it', async ({
		clock,
	}) => {
		const signals: AbortSignal[] = []

		const onSubmit = vi.fn()

		const ask = (_value: string, signal: AbortSignal) => {
			signals.push(signal)

			return never()
		}

		renderFieldHooks({ checks: { name: { ask } }, onSubmit })

		await submit()

		await clock.advance(9_999)

		expect(onSubmit).not.toHaveBeenCalled()

		await clock.advance(1)

		expect(signals.map((signal) => signal.aborted)).toEqual([true])

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('still refuses when a write changes the question while the submit waits', async () => {
		const answer = deferred<Answer>()

		const ask = (value: string) => (value === 'ada' ? answer.promise : never())

		const onSubmit = vi.fn()

		const onInvalidSubmit = vi.fn()

		const { result } = renderFieldHooks({
			checks: { name: { ask, debounce: 0 } },
			onSubmit,
			onInvalidSubmit,
		})

		await write(result, 'name', 'ada')

		await submit()

		await write(result, 'name', 'grace')

		expect(onInvalidSubmit).not.toHaveBeenCalled()

		await act(async () => {
			answer.resolve('Taken.')
		})

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onInvalidSubmit).toHaveBeenCalledOnce()

		// The issue is about the old value, so the field does not show it.
		expect(result.current.name?.errors).toBeUndefined()

		expect(result.current.status?.submitting).toBe(false)
	})

	it('marks the field validating while a submit asks a failed question again', async () => {
		vi.stubGlobal('reportError', vi.fn())

		const ask = vi
			.fn<() => Promise<Answer>>()
			.mockRejectedValueOnce(new Error('offline'))
			.mockReturnValue(never())

		const { result } = renderFieldHooks({ checks: { name: { ask, debounce: 0 } } })

		await write(result, 'name', 'ada')

		// A change of another field does not ask again, so an outage gets no request for each key.
		await write(result, 'email', 'a')

		expect(ask).toHaveBeenCalledOnce()

		await submit()

		expect(ask).toHaveBeenCalledTimes(2)

		expect(result.current.name?.validating).toBe(true)
	})

	it('aborts the check of a refused submit when its question changes in the submit mode', async () => {
		const signals: AbortSignal[] = []

		const ask = (_value: string, signal: AbortSignal) => {
			signals.push(signal)

			return never()
		}

		const { result } = renderFieldHooks({
			validateOn: 'submit',
			validate: { email: () => 'Enter an email.' },
			checks: { name: { ask } },
		})

		await submit()

		await write(result, 'name', 'ada')

		expect(signals.map((signal) => signal.aborted)).toEqual([true])

		expect(result.current.name?.validating).toBe(false)
	})

	it('gives onSubmit the output of the schema that validated, when the schema changes meanwhile', async () => {
		const answer = deferred<Answer>()

		const onSubmit = vi.fn()

		const passes = {
			'~standard': { version: 1, vendor: 'test', validate: (value: unknown) => ({ value }) },
		} satisfies FormSchema

		const Host = ({ schema }: { schema: FormSchema }) => (
			<Form
				defaultValues={defaultValues}
				validate={schemaResolver(schema, defaultValues)}
				checks={{ name: { ask: () => answer.promise } }}
				onSubmit={onSubmit}
			>
				{null}
			</Form>
		)

		const { rerender } = renderUI(<Host schema={passes} />)

		await submit()

		rerender(<Host schema={shortNameSchema} />)

		await act(async () => {
			answer.resolve(undefined)
		})

		expect(onSubmit).toHaveBeenCalledExactlyOnceWith(defaultValues, expect.anything())
	})

	it('drops a submit that a reset ends, and aborts its check', async () => {
		const signals: AbortSignal[] = []

		const onSubmit = vi.fn()

		const ask = (_value: string, signal: AbortSignal) => {
			signals.push(signal)

			return never()
		}

		const { result } = renderFieldHooks({ checks: { name: { ask, debounce: 0 } }, onSubmit })

		await write(result, 'name', 'ada')

		await submit()

		await act(async () => {
			result.current.actions?.reset()
		})

		expect(signals.map((signal) => signal.aborted)).toEqual([true])

		expect(onSubmit).not.toHaveBeenCalled()

		expect(result.current.status).toMatchObject({ submitting: false, validating: false })
	})

	it('drops a submit that <Activity> hides, and unlocks the form', async () => {
		const answer = deferred<Answer>()

		const onSubmit = vi.fn()

		function StatusProbe() {
			return <output data-testid="submitting">{String(useFormStatus()?.submitting)}</output>
		}

		function Host({ mode }: { mode: 'visible' | 'hidden' }) {
			return (
				<Activity mode={mode}>
					<Form
						defaultValues={defaultValues}
						checks={{ name: { ask: () => answer.promise } }}
						onSubmit={onSubmit}
					>
						<StatusProbe />
					</Form>
				</Activity>
			)
		}

		const { rerender } = renderUI(<Host mode="visible" />)

		await submit()

		await act(async () => {
			rerender(<Host mode="hidden" />)
		})

		await act(async () => {
			answer.resolve(undefined)
		})

		await act(async () => {
			rerender(<Host mode="visible" />)
		})

		expect(onSubmit).not.toHaveBeenCalled()

		expect(screen.getByTestId('submitting')).toHaveTextContent('false')
	})
})

describe('Form checks with a schema', () => {
	it('refuses on the issue of the schema, and asks nothing for that field', async () => {
		const ask = vi.fn(async () => undefined)

		const onSubmit = vi.fn()

		const { result } = renderFieldHooks({
			validate: schemaResolver(shortNameSchema, defaultValues),
			checks: { name: { ask } },
			onSubmit,
		})

		await submit()

		expect(ask).not.toHaveBeenCalled()

		expect(onSubmit).not.toHaveBeenCalled()

		expect(result.current.name?.errors).toEqual(['Too short.'])
	})

	it('refuses with an issue of the whole form when a validator hides the issue of the schema', async () => {
		const onSubmit = vi.fn()

		const onInvalidSubmit = vi.fn()

		renderFieldHooks({
			validate: { ...schemaResolver(shortNameSchema, defaultValues), name: () => undefined },
			onSubmit,
			onInvalidSubmit,
		})

		await submit()

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith({}, 'Too short.')
	})
})

describe('Form check announcements', () => {
	/** Renders a form that asks about its `name` field. */
	function renderNameField(ask: () => Promise<Answer>) {
		renderUI(
			<Form
				defaultValues={defaultValues}
				validateOn="change"
				checks={{ name: { ask, debounce: 0 } }}
			>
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

		return { name: screen.getByLabelText('Name'), email: screen.getByLabelText('Email') }
	}

	it('announces an issue that lands in the focused field', async () => {
		const { name } = renderNameField(async () => 'Taken.')

		act(() => name.focus())

		await act(async () => {
			fireEvent.change(name, { target: { value: 'ada' } })
		})

		await expectAnnouncement('Taken.')
	})

	it('announces nothing for a check that passes, or that lands outside the focus', async () => {
		const answers = [deferred<Answer>(), deferred<Answer>()]

		const ask = vi.fn(
			() => (answers[ask.mock.calls.length - 1] as (typeof answers)[number]).promise,
		)

		const { name, email } = renderNameField(ask)

		act(() => name.focus())

		fireEvent.change(name, { target: { value: 'ada' } })

		await act(async () => {
			answers[0]?.resolve(undefined)
		})

		fireEvent.change(name, { target: { value: 'adam' } })

		act(() => email.focus())

		await act(async () => {
			answers[1]?.resolve('Taken.')
		})

		await flushAnnouncer()

		expect(liveRegion()?.textContent ?? '').toBe('')

		expect(name).toHaveAttribute('aria-invalid', 'true')
	})

	it('announces the issue of a group control while a control in it has the focus', async () => {
		renderUI(
			<Form
				defaultValues={{ plan: '' }}
				validateOn="change"
				checks={{ plan: { ask: async () => 'Pick another plan.', debounce: 0 } }}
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

		await act(async () => {
			fireEvent.click(pro)
		})

		await expectAnnouncement('Pick another plan.')
	})
})
