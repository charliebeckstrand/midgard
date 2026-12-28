import { act, renderHook } from '@testing-library/react'
import type { ReactNode, SyntheticEvent } from 'react'
import { Activity, createRef, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import { Calendar } from '../../components/calendar'
import { Checkbox, CheckboxField } from '../../components/checkbox'
import { ColorPanel, ColorPicker } from '../../components/color'
import { Combobox, ComboboxOption } from '../../components/combobox'
import { CommandPalette } from '../../components/command-palette'
import { Confirm } from '../../components/confirm'
import { useControlTarget } from '../../components/control/use-control-target'
import { CopyButton } from '../../components/copy-button'
import { DatePicker } from '../../components/date-picker'
import { Dialog, DialogPanel } from '../../components/dialog'
import { Drawer, DrawerPanel } from '../../components/drawer'
import { Field, Label, Message } from '../../components/fieldset'
import { IconButton } from '../../components/icon-button'
import { Input } from '../../components/input'
import { useInputValue } from '../../components/input/use-input-value'
import { Listbox } from '../../components/listbox'
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '../../components/popover'
import { Rating } from '../../components/rating'
import { Sheet, SheetPanel } from '../../components/sheet'
import { SignaturePad } from '../../components/signature-pad'
import { RangeSlider, Slider } from '../../components/slider'
import { Switch } from '../../components/switch'
import { Tab, TabList, Tabs } from '../../components/tabs'
import { TagInput } from '../../components/tag-input'
import type { FormHelpers, FormProps, FormSchema, SubmitOutcome } from '../../modules/form'
import {
	Form,
	FormFilters,
	FormSubmit,
	schemaResolver,
	useFormActions,
	useFormField,
	useFormSelector,
	useFormStatus,
	useFormValue,
} from '../../modules/form'
import { useFormReducer } from '../../modules/form/use-form-reducer'
import {
	bySlot,
	deferred,
	expectAnnouncement,
	fireEvent,
	getSlot,
	makeChangeEvent,
	makeFocusEvent,
	renderUI,
	screen,
	setupUser,
	within,
} from '../helpers'
import { ariaTargets } from '../helpers/aria-references'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'
import { makeFormWrapper } from '../helpers/form-wrapper'

/** Renders the form-level `valid` flag, which no field probe can show. */
function ValidProbe() {
	const status = useFormStatus()

	return <span data-testid="valid">{String(status?.valid)}</span>
}

/** Renders the form-level `submitting` flag. */
function SubmittingProbe() {
	const status = useFormStatus()

	return <span data-testid="submitting">{String(status?.submitting)}</span>
}

/** The `submitting` flag that {@link SubmittingProbe} shows. */
function submittingFlag(): string | null {
	return screen.getByTestId('submitting').textContent
}

/**
 * Submits the form in `container` inside an async `act`. The submit handler awaits
 * `onSubmit` and then sets state, and the async `act` holds that update.
 */
async function submit(container: HTMLElement) {
	await act(async () => {
		fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
	})
}

/** The values of the one-field forms below. */
type Values = { name: string }

/**
 * Gives a component that captures the form actions during render, and a
 * function that reads them. A case then calls an action from outside the tree.
 */
function captureActions() {
	let captured: ReturnType<typeof useFormActions>

	function ActionsCapture() {
		captured = useFormActions()

		return null
	}

	return { ActionsCapture, actions: () => captured }
}

/**
 * The `it` of Vitest, with a `pending` fixture: the result of a submit that the
 * case holds back. The fixture resolves it after the case, so a case that
 * asserts only the running submit does not settle it.
 */
const pendingIt = it.extend('pending', ({ onTestFinished }) => {
	const pending = deferred()

	onTestFinished(async () => {
		await act(async () => {
			pending.resolve()
		})
	})

	return pending
})

/** A submit event for a handler of {@link useFormReducer} called directly. */
function submitEvent(): SyntheticEvent<HTMLFormElement> {
	const form = document.createElement('form')

	return {
		preventDefault: vi.fn(),
		target: form,
		currentTarget: form,
	} as unknown as SyntheticEvent<HTMLFormElement>
}

describe('Form', () => {
	it('renders with data-slot="form"', () => {
		const { container } = renderUI(
			<Form defaultValues={{ name: '' }}>
				<input name="name" />
			</Form>,
		)

		const el = bySlot(container, 'form')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('FORM')
	})

	it('gives the form element to the ref of the caller', () => {
		const ref = createRef<HTMLFormElement>()

		const { container } = renderUI(
			<Form ref={ref} defaultValues={{ name: '' }}>
				<input name="name" />
			</Form>,
		)

		expect(ref.current).toBe(getSlot(container, 'form'))
	})

	it('re-renders only the typed field, not its siblings', () => {
		const renders = { a: 0, b: 0 }

		function CountingField({ name }: { name: 'a' | 'b' }) {
			const field = useFormField(name)

			renders[name]++

			return (
				<input
					data-slot={`field-${name}`}
					value={(field?.value as string) ?? ''}
					onChange={(event) => field?.setValue(event.target.value)}
				/>
			)
		}

		const { container } = renderUI(
			<Form defaultValues={{ a: '', b: '' }}>
				<CountingField name="a" />
				<CountingField name="b" />
			</Form>,
		)

		const bAfterMount = renders.b

		fireEvent.change(getSlot<HTMLInputElement>(container, 'field-a'), { target: { value: 'x' } })

		// The edited field re-renders with its new value.
		expect(getSlot<HTMLInputElement>(container, 'field-a').value).toBe('x')

		expect(renders.a).toBeGreaterThan(bAfterMount)

		// The untouched sibling does not re-render.
		expect(renders.b).toBe(bAfterMount)
	})

	it('disables the inner fieldset when disabled is set', () => {
		const { container } = renderUI(
			<Form defaultValues={{ name: '' }} disabled>
				<input name="name" />
			</Form>,
		)

		const fieldset = container.querySelector('fieldset')

		expect(fieldset).toBeDisabled()
	})

	it('exposes no unnamed group for the inner fieldset', () => {
		const { container } = renderUI(
			<Form defaultValues={{ name: '' }}>
				<input name="name" aria-label="Name" />
			</Form>,
		)

		// The inner fieldset only cascades `disabled`, and it has no legend.
		expect(container.querySelector('fieldset')).toHaveAttribute('role', 'none')

		expect(within(container).queryByRole('group')).toBeNull()
	})

	it('skips onSubmit and keeps errors when validation fails on submit', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: '' }}
				validate={{ name: (value) => (value ? undefined : 'required') }}
				onSubmit={onSubmit}
			>
				<ValidProbe />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		expect(screen.getByTestId('valid').textContent).toBe('false')
	})

	it('submits when validation passes', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				validate={{ name: (value) => (value ? undefined : 'required') }}
				onSubmit={onSubmit}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSubmit).toHaveBeenCalledWith({ name: 'Ada' }, expect.any(Object))
	})

	it('runs validation on the submit by default, and on each change after it', async () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ name: '' }}
				validate={{ name: (value) => (value ? undefined : 'required') }}
			>
				<Input name="name" />
				<FieldProbe name="name" />
			</Form>,
		)

		fireEvent.blur(getSlot(container, 'input'))

		expect(getFieldProbe('name')).not.toHaveAttribute('data-error')

		await submit(container)

		expect(getFieldProbe('name')).toHaveAttribute('data-error', 'required')

		fireEvent.change(getSlot(container, 'input'), { target: { value: 'Ada' } })

		expect(getFieldProbe('name')).not.toHaveAttribute('data-error')
	})

	it('runs validation on change when validateOn="change"', () => {
		const validator = vi.fn((value: unknown) => (value ? undefined : 'required'))

		function Consumer() {
			const field = useFormField('name')

			return (
				<button type="button" onClick={() => field?.setValue('')}>
					Clear
				</button>
			)
		}

		renderUI(
			<Form defaultValues={{ name: 'Ada' }} validate={{ name: validator }} validateOn="change">
				<Consumer />
			</Form>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Clear' }))

		expect(validator).toHaveBeenCalled()
	})

	it('does not mark an untouched field invalid when another field changes with validateOn="change"', () => {
		const required = (value: unknown) => (value ? undefined : 'required')

		const { container } = renderUI(
			<Form
				defaultValues={{ a: '', b: '' }}
				validate={{ a: required, b: required }}
				validateOn="change"
			>
				<Input name="a" />
				<Input name="b" />
			</Form>,
		)

		const [a, b] = container.querySelectorAll('input')

		fireEvent.change(a as HTMLInputElement, { target: { value: 'x' } })

		expect(a).not.toHaveAttribute('aria-invalid')

		expect(b).not.toHaveAttribute('aria-invalid')
	})

	it('exposes helpers to onSubmit and allows setting external errors', async () => {
		const onSubmit = vi.fn(
			(_values, helpers: { setErrors: (errors: Record<string, string | string[]>) => void }) => {
				helpers.setErrors({ name: 'taken' })
			},
		)

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={onSubmit}>
				<FieldProbe name="name" />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(getFieldProbe('name')).toHaveAttribute('data-error', 'taken')
	})

	it('locks the fields, and disables nothing, while onSubmit is pending', async () => {
		const pending = deferred()

		const onSubmit = vi.fn(() => pending.promise)

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada', bare: '', terms: false }} onSubmit={onSubmit}>
				<Field>
					<Label>Name</Label>
					<Input name="name" />
				</Field>
				<Input name="bare" aria-label="Bare" />
				<CheckboxField>
					<Checkbox name="terms" />
					<Label>Terms</Label>
				</CheckboxField>
				<FieldProbe name="terms" />
				<Button type="button">Preview</Button>
				<button type="submit">Submit</button>
			</Form>,
		)

		const name = screen.getByRole('textbox', { name: 'Name' })

		const bare = screen.getByRole('textbox', { name: 'Bare' })

		const terms = screen.getByRole('checkbox', { name: 'Terms' })

		await submit(container)

		// The control: the submit is in flight.
		expect(onSubmit).toHaveBeenCalledOnce()

		// The fieldset follows only the `disabled` prop.
		expect(container.querySelector('fieldset')).not.toBeDisabled()

		for (const field of [name, bare, terms]) expect(field).toBeEnabled()

		expect(name).toHaveAttribute('readonly')

		expect(bare).toHaveAttribute('readonly')

		// A locked field refuses the write of its control.
		fireEvent.change(name, { target: { value: 'Grace' } })

		fireEvent.click(terms)

		expect(name).toHaveValue('Ada')

		expect(getFieldProbe('terms').textContent).toBe('false')

		// The Control scope is locked, so a Button is inert, and stays enabled.
		const preview = screen.getByRole('button', { name: 'Preview' })

		expect(preview).toBeEnabled()

		expect(preview).toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled()

		await act(async () => {
			pending.resolve()
		})

		expect(name).not.toHaveAttribute('readonly')

		expect(preview).not.toHaveAttribute('aria-disabled')

		// The control: the same writes land once the submit ends.
		fireEvent.change(name, { target: { value: 'Grace' } })

		fireEvent.click(terms)

		expect(name).toHaveValue('Grace')

		expect(getFieldProbe('terms').textContent).toBe('true')
	})

	it('refuses a useFormValue write while a submit runs, and reports no change', async () => {
		const pending = deferred()

		const onValueChange = vi.fn()

		function Setter() {
			const { setValue } = useFormValue<string>('name', { onValueChange })

			return (
				<button type="button" onClick={() => setValue('Grace')}>
					Set
				</button>
			)
		}

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => pending.promise}>
				<Setter />
				<FieldProbe name="name" />
			</Form>,
		)

		await submit(container)

		fireEvent.click(screen.getByRole('button', { name: 'Set' }))

		expect(getFieldProbe('name').textContent).toBe('Ada')

		expect(onValueChange).not.toHaveBeenCalled()

		await act(async () => {
			pending.resolve()
		})

		// The control: the same write lands once the submit ends.
		fireEvent.click(screen.getByRole('button', { name: 'Set' }))

		expect(getFieldProbe('name').textContent).toBe('Grace')

		expect(onValueChange).toHaveBeenCalledWith('Grace')
	})

	pendingIt('announces a running submit politely', async ({ pending }) => {
		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => pending.promise}>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		await expectAnnouncement('Submitting')
	})

	it('ignores a submit while one is in flight', async () => {
		const pending = deferred()

		const onSubmit = vi.fn(() => pending.promise)

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={onSubmit}>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()

		await act(async () => {
			pending.resolve()
		})

		await submit(container)

		expect(onSubmit).toHaveBeenCalledTimes(2)
	})

	pendingIt(
		'leaves the fields of a filter bar inside the form enabled while it submits',
		async ({ pending }) => {
			const { container } = renderUI(
				<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise}>
					<FormFilters aria-label="Filters" defaultValue={{ search: undefined }}>
						<Field>
							<Label>Search</Label>
							<Input name="search" />
						</Field>
						<Button type="button">Clear</Button>
					</FormFilters>
					<SubmittingProbe />
				</Form>,
			)

			await submit(container)

			// The control: the submit is in flight.
			expect(submittingFlag()).toBe('true')

			const search = screen.getByRole('textbox', { name: 'Search' })

			expect(search).toBeEnabled()

			expect(search).not.toHaveAttribute('readonly')

			expect(screen.getByRole('button', { name: 'Clear' })).not.toHaveAttribute('aria-disabled')
		},
	)

	pendingIt(
		'leaves a library button that writes no field live while a submit runs',
		async ({ pending }) => {
			const onValueChange = vi.fn()

			const onPressedChange = vi.fn()

			const { container } = renderUI(
				<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise}>
					<Tabs value="a" onValueChange={onValueChange}>
						<TabList aria-label="Sections">
							<Tab value="a">Profile</Tab>
							<Tab value="b">Billing</Tab>
						</TabList>
					</Tabs>
					<CopyButton text="token" aria-label="Copy token" />
					<IconButton icon={<svg />} aria-label="Pin" onPressedChange={onPressedChange} />
					<Button type="button">Preview</Button>
					<SubmittingProbe />
				</Form>,
			)

			await submit(container)

			// The control: the submit is in flight, and a plain Button is inert.
			expect(submittingFlag()).toBe('true')

			expect(screen.getByRole('button', { name: 'Preview' })).toHaveAttribute(
				'aria-disabled',
				'true',
			)

			const billing = screen.getByRole('tab', { name: 'Billing' })

			expect(billing).not.toHaveAttribute('aria-disabled')

			expect(screen.getByRole('button', { name: 'Copy token' })).not.toHaveAttribute(
				'aria-disabled',
			)

			fireEvent.click(billing)

			expect(onValueChange).toHaveBeenCalledWith('b')

			const pin = screen.getByRole('button', { name: 'Pin' })

			expect(pin).not.toHaveAttribute('aria-disabled')

			fireEvent.click(pin)

			expect(onPressedChange).toHaveBeenCalledWith(true)
		},
	)

	// The lock is context, so it follows the tree into the portal of an overlay.
	// A field there belongs to the form and locks. The standard Close of the
	// default footer writes no field.
	pendingIt.for([
		['Dialog', Dialog, DialogPanel],
		['Drawer', Drawer, DrawerPanel],
		['Sheet', Sheet, SheetPanel],
	] as const)(
		'locks the fields of a %s in a submitting form, and keeps its close live',
		async ([, Root, Panel], { pending }) => {
			const onOpenChange = vi.fn()

			const { container } = renderUI(
				<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise}>
					<Root open onOpenChange={onOpenChange}>
						<Panel aria-label="Details">
							<Field>
								<Label>Name</Label>
								<Input name="name" />
							</Field>
						</Panel>
					</Root>
				</Form>,
			)

			await submit(container)

			expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAttribute('readonly')

			const close = screen.getByRole('button', { name: 'Close' })

			expect(close).not.toHaveAttribute('aria-disabled')

			fireEvent.click(close)

			expect(onOpenChange).toHaveBeenCalledWith(false)
		},
	)

	pendingIt(
		'locks the fields of a Popover in a submitting form, and keeps its close live',
		async ({ pending }) => {
			const onOpenChange = vi.fn()

			const { container } = renderUI(
				<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise}>
					<Popover open onOpenChange={onOpenChange}>
						<PopoverTrigger>Open</PopoverTrigger>
						<PopoverContent>
							<Input name="name" aria-label="Name" />
							<PopoverClose />
						</PopoverContent>
					</Popover>
				</Form>,
			)

			await submit(container)

			expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAttribute('readonly')

			const close = screen.getByRole('button', { name: 'Close' })

			expect(close).not.toHaveAttribute('aria-disabled')

			fireEvent.click(close)

			expect(onOpenChange).toHaveBeenCalledWith(false)
		},
	)

	pendingIt(
		'keeps the close of a CommandPalette live in a submitting form',
		async ({ pending }) => {
			const onOpenChange = vi.fn()

			const { container } = renderUI(
				<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise}>
					<CommandPalette open onOpenChange={onOpenChange}>
						<div>Items</div>
					</CommandPalette>
				</Form>,
			)

			await submit(container)

			const close = screen.getByRole('button', { name: 'Close' })

			expect(close).not.toHaveAttribute('aria-disabled')

			fireEvent.click(close)

			expect(onOpenChange).toHaveBeenCalledWith(false)
		},
	)

	pendingIt(
		'keeps the Cancel of a Confirm live in a submitting form, and locks its action',
		async ({ pending }) => {
			const onCancel = vi.fn()

			const onConfirm = vi.fn()

			const { container } = renderUI(
				<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise}>
					<Confirm
						open
						onOpenChange={() => {}}
						title="Discard the draft?"
						onCancel={onCancel}
						onConfirm={onConfirm}
					/>
				</Form>,
			)

			await submit(container)

			const confirm = screen.getByRole('button', { name: 'Confirm' })

			expect(confirm).toHaveAttribute('aria-disabled', 'true')

			fireEvent.click(confirm)

			expect(onConfirm).not.toHaveBeenCalled()

			const cancel = screen.getByRole('button', { name: 'Cancel' })

			expect(cancel).not.toHaveAttribute('aria-disabled')

			fireEvent.click(cancel)

			expect(onCancel).toHaveBeenCalled()
		},
	)

	it('drops a slow submit that resolves after a reset', async () => {
		const pending = deferred<{ fieldErrors: { name: string } }>()

		const onSubmit = vi.fn(() => pending.promise)

		// A FormReset ignores a click while a submit runs, so the case drives the
		// reset through the actions.
		const { ActionsCapture, actions } = captureActions()

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={onSubmit}>
				<ActionsCapture />
				<FieldProbe name="name" />
				<ValidProbe />
				<SubmittingProbe />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		// The control: the submit is in flight. Without it, every assertion below
		// also holds for a form that never submitted.
		expect(onSubmit).toHaveBeenCalledOnce()

		expect(submittingFlag()).toBe('true')

		// Reset supersedes the in-flight submit and clears its pending state.
		await act(async () => {
			actions()?.reset()
		})

		// The handler resolves only now; its stale fieldErrors must be dropped.
		await act(async () => {
			pending.resolve({ fieldErrors: { name: 'taken on the server' } })
		})

		// The value proves that the probe reads a live field. Without it, the missing
		// error below also holds for a probe outside the `Form`.
		expect(getFieldProbe('name').textContent).toBe('Ada')

		expect(getFieldProbe('name')).not.toHaveAttribute('data-error')

		expect(screen.getByTestId('valid').textContent).toBe('true')

		expect(submittingFlag()).toBe('false')
	})

	it('unlocks a form that <Activity> hid while a submit ran', async () => {
		const pending = deferred()

		const onSubmit = vi.fn(() => pending.promise)

		const onSettled = vi.fn()

		function Host({ mode }: { mode: 'visible' | 'hidden' }) {
			return (
				<Activity mode={mode}>
					<Form defaultValues={{ name: 'Ada' }} onSubmit={onSubmit} onSettled={onSettled}>
						<SubmittingProbe />
						<button type="submit">Submit</button>
					</Form>
				</Activity>
			)
		}

		const { container, rerender } = renderUI(<Host mode="visible" />)

		await submit(container)

		// The control: the submit is in flight before the hide.
		expect(submittingFlag()).toBe('true')

		await act(async () => {
			rerender(<Host mode="hidden" />)
		})

		// The handler settles while the form is hidden.
		await act(async () => {
			pending.resolve()
		})

		await act(async () => {
			rerender(<Host mode="visible" />)
		})

		// The hide superseded the submit, so its outcome does not report.
		expect(onSettled).not.toHaveBeenCalled()

		expect(submittingFlag()).toBe('false')

		// The lock is gone: a new submit reaches `onSubmit`.
		await submit(container)

		expect(onSubmit).toHaveBeenCalledTimes(2)
	})

	it('drops a helpers.setErrors call from a submit that a reset superseded', async () => {
		const pending = deferred()

		const onSubmit = vi.fn(async (_values: unknown, helpers: FormHelpers<{ name: string }>) => {
			await pending.promise

			helpers.setErrors({ name: 'taken on the server' })
		})

		const { ActionsCapture, actions } = captureActions()

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={onSubmit}>
				<ActionsCapture />
				<FieldProbe name="name" />
				<ValidProbe />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()

		await act(async () => {
			actions()?.reset()
		})

		// The handler writes its errors only now, after the reset.
		await act(async () => {
			pending.resolve(undefined)
		})

		expect(getFieldProbe('name').textContent).toBe('Ada')

		expect(getFieldProbe('name')).not.toHaveAttribute('data-error')

		expect(screen.getByTestId('valid').textContent).toBe('true')
	})

	it('keeps its own submit live when onSubmit calls helpers.reset, then settles', async () => {
		const pending = deferred()

		const onReset = vi.fn()

		const onSettled = vi.fn()

		const onSubmit = vi.fn(async (_values: Values, helpers: FormHelpers<Values>) => {
			helpers.reset()

			await pending.promise
		})

		const { ActionsCapture, actions } = captureActions()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={onSubmit}
				onSettled={onSettled}
				onReset={onReset}
			>
				<ActionsCapture />
				<FieldProbe name="name" />
				<SubmittingProbe />
				<button type="submit">Submit</button>
			</Form>,
		)

		act(() => {
			actions()?.setValue('name', 'Grace')
		})

		await submit(container)

		// The control: the handler got the edited values. Without it, the
		// outcome below also holds for a submit of the defaults.
		expect(onSubmit).toHaveBeenCalledWith({ name: 'Grace' }, expect.anything())

		// The helper resets the store, but the attempt stays in flight.
		expect(onReset).toHaveBeenCalledOnce()

		expect(getFieldProbe('name').textContent).toBe('Ada')

		expect(submittingFlag()).toBe('true')

		await act(async () => {
			pending.resolve()
		})

		// The outcome carries the submitted values, not the values after the reset.
		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: true, values: { name: 'Grace' } })

		expect(submittingFlag()).toBe('false')
	})

	it('reports a throw that follows helpers.reset inside onSubmit', async () => {
		const failure = new Error('save failed')

		const onReset = vi.fn()

		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={(_values: Values, helpers: FormHelpers<Values>) => {
					helpers.reset()

					throw failure
				}}
				onSettled={onSettled}
				onReset={onReset}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onReset).toHaveBeenCalledOnce()

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: false, error: failure })
	})

	it('fails the attempt when a helper writes an issue, as a returned issue does', async () => {
		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={(_values, helpers) => {
					helpers.setErrors({ name: 'taken' })
				}}
				onSettled={onSettled}
			>
				<FieldProbe name="name" />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(getFieldProbe('name')).toHaveAttribute('data-error', 'taken')

		expect(onSettled).not.toHaveBeenCalled()
	})

	it('fails the attempt when helpers.setFormError writes an issue', async () => {
		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={(_values, helpers) => {
					helpers.setFormError('Invalid credentials')
				}}
				onSettled={onSettled}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSettled).not.toHaveBeenCalled()
	})

	it.each([
		[
			'a clear of the issue of the whole form',
			(helpers: FormHelpers<Values>) => {
				helpers.setFormError('Retrying')

				helpers.setFormError(null)
			},
		],
		[
			'a clear of the field',
			(helpers: FormHelpers<Values>) => {
				helpers.setErrors({ name: 'taken' })

				helpers.setErrors({ name: undefined })
			},
		],
		[
			'a reset',
			(helpers: FormHelpers<Values>) => {
				helpers.setErrors({ name: 'taken' })

				helpers.reset()
			},
		],
	])('settles as a success when %s takes back a helper issue', async (_, write) => {
		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={(_values, helpers) => write(helpers)}
				onSettled={onSettled}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: true, values: { name: 'Ada' } })
	})

	it('delivers { ok: true, values } to onSettled when onSubmit returns void', async () => {
		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => {}} onSettled={onSettled}>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: true, values: { name: 'Ada' } })
	})

	// Q2-C10: a submit that passes validation with no handler ends there.
	it('delivers { ok: true, values } to onSettled when no onSubmit is set', async () => {
		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSettled={onSettled}>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: true, values: { name: 'Ada' } })
	})

	describe('with a schemaResolver map', () => {
		type Raw = { name: string; age: string }

		type Parsed = { name: string; age: number }

		// A schema that trims the name and coerces the age, as a Zod `.trim()` and
		// `z.coerce.number()` do.
		const schema = {
			'~standard': {
				version: 1,
				vendor: 'test',
				types: undefined as { input: Raw; output: Parsed } | undefined,
				validate: (value: unknown) => {
					const { name, age } = value as Raw

					return { value: { name: name.trim(), age: Number(age) } }
				},
			},
		} satisfies FormSchema

		const defaults: Raw = { name: '  Ada  ', age: '36' }

		it('gives the output of the schema to onSubmit and onSettled, and keeps the raw values in the fields', async () => {
			const onSubmit = vi.fn()

			const onSettled = vi.fn()

			const { container } = renderUI(
				<Form
					defaultValues={defaults}
					validate={schemaResolver(schema, defaults)}
					onSubmit={onSubmit}
					onSettled={onSettled}
				>
					<FieldProbe name="name" />
				</Form>,
			)

			await submit(container)

			expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Ada', age: 36 }, expect.anything())

			expect(onSettled).toHaveBeenCalledExactlyOnceWith({
				ok: true,
				values: { name: 'Ada', age: 36 },
			})

			expect(getFieldProbe('name').value).toBe('  Ada  ')
		})

		it('settles with the output of the schema when no onSubmit is set', async () => {
			const onSettled = vi.fn()

			const { container } = renderUI(
				<Form
					defaultValues={defaults}
					validate={schemaResolver(schema, defaults)}
					onSettled={onSettled}
				>
					{null}
				</Form>,
			)

			await submit(container)

			expect(onSettled).toHaveBeenCalledExactlyOnceWith({
				ok: true,
				values: { name: 'Ada', age: 36 },
			})
		})

		it('refuses a submit on a schema issue at a key that the defaults do not hold', async () => {
			const strict = {
				'~standard': {
					version: 1,
					vendor: 'test',
					validate: () => ({ issues: [{ path: ['terms'], message: 'Accept the terms' }] }),
				},
			} satisfies FormSchema

			const onSubmit = vi.fn()

			const onInvalidSubmit = vi.fn()

			const { container } = renderUI(
				<Form
					defaultValues={defaults}
					validate={schemaResolver(strict, defaults)}
					onSubmit={onSubmit}
					onInvalidSubmit={onInvalidSubmit}
				>
					{null}
				</Form>,
			)

			await submit(container)

			expect(onSubmit).not.toHaveBeenCalled()

			expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith({}, 'Accept the terms')
		})
	})

	it('does not fire onSettled when validation refuses a submit with no onSubmit', async () => {
		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: '' }}
				validate={{ name: (value) => (value ? undefined : 'required') }}
				onSettled={onSettled}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSettled).not.toHaveBeenCalled()
	})

	it('delivers { ok: false, error } to onSettled when onSubmit throws', async () => {
		const failure = new Error('rate limited')

		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={() => {
					throw failure
				}}
				onSettled={onSettled}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: false, error: failure })
	})

	it('wraps non-Error throws in Error before delivering them to onSettled', async () => {
		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={() => {
					throw 'boom'
				}}
				onSettled={onSettled}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSettled).toHaveBeenCalledTimes(1)

		const outcome = onSettled.mock.calls[0]?.[0] as { ok: false; error: Error }

		expect(outcome.ok).toBe(false)

		expect(outcome.error).toBeInstanceOf(Error)

		expect(outcome.error.message).toBe('boom')
	})

	it('settles with the submitted values when a value changes while onSubmit is pending', async () => {
		const pending = deferred()

		const onSettled = vi.fn()

		const { ActionsCapture, actions } = captureActions()

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => pending.promise} onSettled={onSettled}>
				<ActionsCapture />
				<FieldProbe name="name" />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		// A write from outside the disabled fieldset, while the submit is in flight.
		act(() => {
			actions()?.setValue('name', 'Grace')
		})

		// The control: the write landed. Without it, the outcome below also holds
		// for a write that never happened.
		expect(getFieldProbe('name').textContent).toBe('Grace')

		await act(async () => {
			pending.resolve()
		})

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: true, values: { name: 'Ada' } })
	})

	it('delivers one outcome when onSettled throws on success', async () => {
		const failure = new Error('navigation failed')

		const onSettled = vi.fn((outcome: SubmitOutcome<Values>) => {
			if (outcome.ok) throw failure
		})

		// The hook alone: React drops the promise of a submit handler, so the
		// throw that leaves the handler shows only on that promise.
		const { result } = renderHook(() =>
			useFormReducer<Values>({
				defaultValues: { name: 'Ada' },
				validateOn: 'touched',
				onSubmit: () => {},
				onSettled,
			}),
		)

		let thrown: unknown

		await act(async () => {
			await result.current.handleSubmit(submitEvent()).catch((error: unknown) => {
				thrown = error
			})
		})

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: true, values: { name: 'Ada' } })

		// The throw is not reported as a failed submit, and it is not lost.
		expect(thrown).toBe(failure)
	})

	it.each([
		['an empty map', {}],
		['an undefined entry', { name: undefined }],
		['an empty array entry', { name: [] }],
	])('settles ok: true when the fieldErrors of onSubmit hold %s', async (_, fieldErrors) => {
		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={() => ({ fieldErrors })}
				onSettled={onSettled}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: true, values: { name: 'Ada' } })
	})

	it('clears the field and settles ok: true when a later fieldErrors entry is undefined', async () => {
		const onSettled = vi.fn()

		const onSubmit = vi
			.fn()
			.mockReturnValueOnce({ fieldErrors: { name: 'taken on the server' } })
			.mockReturnValueOnce({ fieldErrors: { name: undefined } })

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={onSubmit} onSettled={onSettled}>
				<FieldProbe name="name" />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(getFieldProbe('name')).toHaveAttribute('data-error', 'taken on the server')

		expect(onSettled).not.toHaveBeenCalled()

		await submit(container)

		expect(getFieldProbe('name')).not.toHaveAttribute('data-error')

		expect(onSettled).toHaveBeenCalledExactlyOnceWith({ ok: true, values: { name: 'Ada' } })
	})

	it('keeps an empty-string fieldErrors entry mid-flow', async () => {
		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={() => ({ fieldErrors: { name: '' } })}
				onSettled={onSettled}
			>
				<ValidProbe />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		// `''` normalizes to `['']`, which is an issue.
		expect(screen.getByTestId('valid').textContent).toBe('false')

		expect(onSettled).not.toHaveBeenCalled()
	})

	it('keeps a server fieldErrors issue when a sibling field changes', async () => {
		const required = (value: unknown) => (value ? undefined : 'required')

		const { container } = renderUI(
			<Form
				validateOn="touched"
				defaultValues={{ address: 'Nowhere', name: 'Home' }}
				validate={{ address: required, name: required }}
				onSubmit={() => ({ fieldErrors: { address: 'That address was not found.' } })}
			>
				<Input name="address" />
				<Input name="name" />
				<FieldProbe name="address" />
				<ValidProbe />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(getFieldProbe('address')).toHaveAttribute('data-error', 'That address was not found.')

		const [address, name] = container.querySelectorAll('input')

		fireEvent.change(name as HTMLInputElement, { target: { value: 'Office' } })

		expect(getFieldProbe('address')).toHaveAttribute('data-error', 'That address was not found.')

		expect(screen.getByTestId('valid').textContent).toBe('false')

		// An edit to the field that carries the issue still clears it.
		fireEvent.change(address as HTMLInputElement, { target: { value: '1 Main St' } })

		expect(getFieldProbe('address')).not.toHaveAttribute('data-error')

		expect(screen.getByTestId('valid').textContent).toBe('true')
	})

	it('shows the fieldErrors that a server function returns from a serialized copy of the values', async () => {
		const onSettled = vi.fn()

		// A server function gets a serialized copy of its arguments, and no helpers.
		const register = vi.fn(async (values: { name: string }) => {
			const copy: { name: string } = JSON.parse(JSON.stringify(values))

			return copy.name === 'Ada' ? { fieldErrors: { name: 'taken on the server' } } : undefined
		})

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={(values) => register(values)}
				onSettled={onSettled}
			>
				<FieldProbe name="name" />
				<ValidProbe />
				<button type="submit">Submit</button>
			</Form>,
		)

		// No client validator: validity must track the live error map, not a
		// validator pass that can't see server errors.
		expect(screen.getByTestId('valid').textContent).toBe('true')

		await submit(container)

		expect(register).toHaveBeenCalledExactlyOnceWith({ name: 'Ada' })

		expect(getFieldProbe('name')).toHaveAttribute('data-error', 'taken on the server')

		expect(screen.getByTestId('valid').textContent).toBe('false')

		expect(onSettled).not.toHaveBeenCalled()
	})

	it('marks an object-valued field clean after restoring its structural value', () => {
		function Controls() {
			const field = useFormField('tags')

			return (
				<>
					<button type="button" onClick={() => field?.setValue(['a'])}>
						mutate
					</button>
					<button type="button" onClick={() => field?.setValue([])}>
						restore
					</button>
				</>
			)
		}

		renderUI(
			<Form defaultValues={{ tags: [] as string[] }}>
				<FieldProbe name="tags" />
				<Controls />
			</Form>,
		)

		expect(getFieldProbe('tags')).toHaveAttribute('data-dirty', 'false')

		act(() => {
			screen.getByText('mutate').click()
		})

		expect(getFieldProbe('tags')).toHaveAttribute('data-dirty', 'true')

		act(() => {
			screen.getByText('restore').click()
		})

		expect(getFieldProbe('tags')).toHaveAttribute('data-dirty', 'false')
	})

	it('replaces values, and shifts the dirty baseline, when the `values` reference changes', () => {
		function Host() {
			const [values, setValues] = useState({ name: 'Ada' })

			return (
				<>
					<button type="button" onClick={() => setValues({ name: 'Grace' })}>
						sync
					</button>
					<Form defaultValues={{ name: '' }} values={values}>
						<FieldProbe name="name" />
					</Form>
				</>
			)
		}

		renderUI(<Host />)

		expect(getFieldProbe('name').textContent).toBe('Ada')

		expect(getFieldProbe('name')).toHaveAttribute('data-dirty', 'false')

		act(() => {
			screen.getByText('sync').click()
		})

		expect(getFieldProbe('name').textContent).toBe('Grace')

		expect(getFieldProbe('name')).toHaveAttribute('data-dirty', 'false')
	})

	it('preserves touched and errors across a controlled values sync', () => {
		function Host() {
			const [values, setValues] = useState({ name: '' })

			return (
				<>
					<button type="button" onClick={() => setValues({ name: 'server-data' })}>
						sync
					</button>
					<Form
						defaultValues={{ name: '' }}
						values={values}
						validate={{ name: (v) => (v.length === 0 ? 'required' : undefined) }}
					>
						<FieldProbe name="name" />
					</Form>
				</>
			)
		}

		const { container } = renderUI(<Host />)

		const form = getSlot<HTMLFormElement>(container, 'form')

		// Touch the form so `touched.name` and `errors.name` exist before sync.
		act(() => {
			fireEvent.submit(form)
		})

		expect(getFieldProbe('name')).toHaveAttribute('data-touched', 'true')

		expect(getFieldProbe('name')).toHaveAttribute('data-error', 'required')

		act(() => {
			screen.getByText('sync').click()
		})

		expect(getFieldProbe('name')).toHaveAttribute('data-touched', 'true')

		expect(getFieldProbe('name')).toHaveAttribute('data-error', 'required')
	})

	it('does not re-sync when the values reference is unchanged across renders', () => {
		const stableValues = { name: 'Ada' }

		const { ActionsCapture, actions } = captureActions()

		function Host() {
			const [tick, setTick] = useState(0)

			return (
				<>
					<button type="button" onClick={() => setTick((prev) => prev + 1)}>
						bump · {tick}
					</button>
					<Form defaultValues={{ name: '' }} values={stableValues}>
						<ActionsCapture />
						<FieldProbe name="name" />
					</Form>
				</>
			)
		}

		renderUI(<Host />)

		expect(getFieldProbe('name').textContent).toBe('Ada')

		// A local write that a re-sync to `stableValues` would replace with 'Ada'.
		act(() => {
			actions()?.setValue('name', 'Grace')
		})

		expect(getFieldProbe('name').textContent).toBe('Grace')

		act(() => {
			screen.getByText(/bump/).click()
		})

		// The reference is the same, so no sync runs and the local write stays.
		expect(getFieldProbe('name').textContent).toBe('Grace')
	})

	it('re-syncs to defaultValues when controlled values transitions back to undefined', () => {
		function Host() {
			const [values, setValues] = useState<{ name: string } | undefined>({ name: 'Ada' })

			return (
				<>
					<button type="button" onClick={() => setValues(undefined)}>
						clear
					</button>
					<Form defaultValues={{ name: 'baseline' }} values={values}>
						<FieldProbe name="name" />
					</Form>
				</>
			)
		}

		renderUI(<Host />)

		expect(getFieldProbe('name').textContent).toBe('Ada')

		act(() => {
			screen.getByText('clear').click()
		})

		expect(getFieldProbe('name').textContent).toBe('baseline')
	})

	it('reset(nextDefaults) shifts the baseline and clears errors and touched', () => {
		function Consumer() {
			const actions = useFormActions()

			return (
				<button type="button" onClick={() => actions?.reset({ name: 'Grace' })}>
					reset-new
				</button>
			)
		}

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				validate={{ name: (v) => (v.length === 0 ? 'required' : undefined) }}
			>
				<Consumer />
				<FieldProbe name="name" />
			</Form>,
		)

		const form = getSlot<HTMLFormElement>(container, 'form')

		// Dirty the form and provoke an error before the reset.
		act(() => {
			fireEvent.submit(form)
		})

		expect(getFieldProbe('name')).toHaveAttribute('data-touched', 'true')

		act(() => {
			screen.getByText('reset-new').click()
		})

		expect(getFieldProbe('name').textContent).toBe('Grace')

		expect(getFieldProbe('name')).toHaveAttribute('data-dirty', 'false')

		expect(getFieldProbe('name')).toHaveAttribute('data-touched', 'false')

		expect(getFieldProbe('name')).not.toHaveAttribute('data-error')
	})

	it('reset() with no args reverts to the original defaultValues', () => {
		function Consumer() {
			const actions = useFormActions()

			return (
				<>
					<button type="button" onClick={() => actions?.setValue('name', 'Grace')}>
						mutate
					</button>
					<button type="button" onClick={() => actions?.reset()}>
						reset
					</button>
				</>
			)
		}

		renderUI(
			<Form defaultValues={{ name: 'Ada' }}>
				<Consumer />
				<FieldProbe name="name" />
			</Form>,
		)

		act(() => {
			screen.getByText('mutate').click()
		})

		expect(getFieldProbe('name').textContent).toBe('Grace')

		act(() => {
			screen.getByText('reset').click()
		})

		expect(getFieldProbe('name').textContent).toBe('Ada')
	})
})

describe('useFormReducer controlled sync', () => {
	/** Renders the hook with a controlled `values` prop, and records each commit. */
	function renderControlled(initial: Values) {
		const commits: Array<{ prop: Values; state: Record<string, unknown> }> = []

		const view = renderHook(
			({ values }: { values: Values }) => {
				const result = useFormReducer<Values>({
					defaultValues: { name: '' },
					values,
					validateOn: 'touched',
				})

				useLayoutEffect(() => {
					commits.push({ prop: values, state: result.formState.values })
				})

				return result
			},
			{ initialProps: { values: initial } },
		)

		return { ...view, commits }
	}

	it('never commits a controlled change with the values from before it', () => {
		const { rerender, commits } = renderControlled({ name: 'Ada' })

		rerender({ values: { name: 'Grace' } })

		expect(commits.map(({ prop, state }) => [prop.name, state.name])).toEqual([
			['Ada', 'Ada'],
			['Grace', 'Grace'],
		])
	})

	it('publishes to the store once per controlled change', () => {
		const { result, rerender } = renderControlled({ name: 'Ada' })

		const listener = vi.fn()

		const unsubscribe = result.current.store.subscribe(listener)

		const next = { name: 'Grace' }

		rerender({ values: next })

		expect(listener).toHaveBeenCalledOnce()

		expect(result.current.store.getState().values).toBe(next)

		unsubscribe()
	})

	it('reads the same value from getValue as the field slice in each render', () => {
		const renders: Array<[unknown, unknown]> = []

		function Reader() {
			const actions = useFormActions()

			const field = useFormField('name')

			renders.push([actions?.getValue('name'), field?.value])

			return (
				<button type="button" onClick={() => actions?.setValue('name', 'Lin')}>
					write
				</button>
			)
		}

		function Host() {
			const [values, setValues] = useState({ name: 'Ada' })

			return (
				<>
					<button type="button" onClick={() => setValues({ name: 'Grace' })}>
						sync
					</button>
					<Form defaultValues={{ name: '' }} values={values}>
						<Reader />
					</Form>
				</>
			)
		}

		renderUI(<Host />)

		act(() => {
			screen.getByText('sync').click()
		})

		act(() => {
			screen.getByText('write').click()
		})

		for (const [read, slice] of renders) expect(read).toBe(slice)

		expect(renders.map(([read]) => read)).toEqual(expect.arrayContaining(['Ada', 'Grace', 'Lin']))

		expect(renders.at(-1)).toEqual(['Lin', 'Lin'])
	})
})

describe('form hooks outside a Form', () => {
	it.each<[string, () => unknown]>([
		['useFormActions returns undefined', () => useFormActions()],
		['useFormField returns undefined', () => useFormField('name')],
		['useFormStatus returns undefined', () => useFormStatus()],
		['useFormSelector returns undefined', () => useFormSelector((state) => state.values)],
	])('%s', (_name, useHook) => {
		const { result } = renderHook(useHook)

		expect(result.current).toBeUndefined()
	})
})

describe('useFormActions', () => {
	it('returns a stable actions object across re-renders', () => {
		const wrapper = makeFormWrapper({ defaultValues: { name: 'Ada' } })

		const { result, rerender } = renderHook(() => useFormActions(), { wrapper })

		const first = result.current

		rerender()

		expect(result.current).toBe(first)
	})

	it('keeps the actions identity when onReset changes, and calls the newest onReset', () => {
		const firstOnReset = vi.fn()

		const nextOnReset = vi.fn()

		let onReset = firstOnReset

		const wrapper = ({ children }: { children: ReactNode }) => (
			<Form defaultValues={{ name: 'Ada' }} onReset={onReset}>
				{children}
			</Form>
		)

		const { result, rerender } = renderHook(() => useFormActions(), { wrapper })

		const first = result.current

		onReset = nextOnReset

		rerender()

		expect(result.current).toBe(first)

		act(() => result.current?.reset())

		expect(firstOnReset).not.toHaveBeenCalled()

		expect(nextOnReset).toHaveBeenCalledOnce()
	})
})

describe('useFormField', () => {
	it('returns undefined when name is missing', () => {
		const wrapper = makeFormWrapper({ defaultValues: { name: 'Ada' } })

		const { result } = renderHook(() => useFormField(undefined), { wrapper })

		expect(result.current).toBeUndefined()
	})

	it('updates value via setValue and dirties the field', () => {
		const wrapper = makeFormWrapper({ defaultValues: { name: 'Ada' } })

		const { result } = renderHook(() => useFormField('name'), { wrapper })

		expect(result.current?.value).toBe('Ada')

		expect(result.current?.dirty).toBe(false)

		act(() => {
			result.current?.setValue('Grace')
		})

		expect(result.current?.value).toBe('Grace')

		expect(result.current?.dirty).toBe(true)
	})

	it('follows the field that a new name binds', () => {
		const wrapper = makeFormWrapper({ defaultValues: { name: 'Ada', email: '' } })

		const { result, rerender } = renderHook(
			({ name }) => ({ field: useFormField(name), actions: useFormActions() }),
			{ wrapper, initialProps: { name: 'name' } },
		)

		rerender({ name: 'email' })

		act(() => {
			result.current.actions?.setValue('email', 'ada@example.com')
		})

		expect(result.current.field?.value).toBe('ada@example.com')
	})

	it('marks the field as touched via setTouched', () => {
		const wrapper = makeFormWrapper({ defaultValues: { name: 'Ada' } })

		const { result } = renderHook(() => useFormField('name'), { wrapper })

		expect(result.current?.touched).toBe(false)

		act(() => {
			result.current?.setTouched()
		})

		expect(result.current?.touched).toBe(true)
	})
})

describe('useInputValue bound to a Form field', () => {
	it('updates the form value and calls external onChange', () => {
		const onChange = vi.fn()

		const wrapper = makeFormWrapper({ defaultValues: { name: '' } })

		const { result } = renderHook(
			() => useInputValue<HTMLInputElement>({ name: 'name', onChange }),
			{
				wrapper,
			},
		)

		expect(result.current.value).toBe('')

		act(() => {
			result.current.onChange?.(
				makeChangeEvent<HTMLInputElement>({
					target: { value: 'hello' } as HTMLInputElement,
				}),
			)
		})

		expect(result.current.value).toBe('hello')

		expect(onChange).toHaveBeenCalled()
	})

	it('marks the field as touched and calls external onBlur', () => {
		const onBlur = vi.fn()

		const wrapper = makeFormWrapper({ defaultValues: { name: '' } })

		const { result } = renderHook(
			() => ({
				input: useInputValue<HTMLInputElement>({ name: 'name', onBlur }),
				field: useFormField('name'),
			}),
			{ wrapper },
		)

		expect(result.current.field?.touched).toBe(false)

		act(() => {
			result.current.input.onBlur?.(makeFocusEvent<HTMLInputElement>())
		})

		expect(result.current.field?.touched).toBe(true)

		expect(onBlur).toHaveBeenCalledOnce()
	})
})

describe('useFormStatus', () => {
	it('returns form-level status flags', () => {
		const wrapper = makeFormWrapper({ defaultValues: { name: 'Ada' } })

		const { result } = renderHook(() => useFormStatus(), { wrapper })

		expect(result.current).toEqual({
			submitting: false,
			dirty: false,
			valid: true,
			touched: false,
			validating: false,
		})
	})

	it('reads only the named fields for a group', () => {
		const wrapper = makeFormWrapper({
			defaultValues: { name: 'Ada', email: '', city: '' },
			validate: { email: (value) => (value ? undefined : 'Enter an email.') },
			validateOn: 'change',
		})

		const { result } = renderHook(
			() => ({
				step: useFormStatus(['name', 'city']),
				other: useFormStatus(['email']),
				form: useFormStatus(),
				actions: useFormActions(),
			}),
			{ wrapper },
		)

		act(() => {
			result.current.actions?.setValue('email', 'x')
		})

		act(() => {
			result.current.actions?.setValue('email', '')
		})

		act(() => {
			result.current.actions?.setTouched('email')
		})

		expect(result.current.step).toEqual({
			submitting: false,
			dirty: false,
			valid: true,
			touched: false,
			validating: false,
		})

		expect(result.current.other).toEqual({
			submitting: false,
			dirty: false,
			valid: false,
			touched: true,
			validating: false,
		})

		expect(result.current.form?.valid).toBe(false)

		expect(result.current.form?.touched).toBe(true)

		act(() => {
			result.current.actions?.setValue('city', 'Paris')
		})

		expect(result.current.step?.dirty).toBe(true)
	})

	it('counts an issue that setErrors sets on a field of the group', () => {
		const wrapper = makeFormWrapper({ defaultValues: { name: 'Ada', city: '' } })

		const { result } = renderHook(
			() => ({ step: useFormStatus(['city']), actions: useFormActions() }),
			{ wrapper },
		)

		act(() => {
			result.current.actions?.setErrors({ city: 'We do not ship there.' })
		})

		expect(result.current.step?.valid).toBe(false)
	})

	it('shows the issues of a skipped step when setTouched marks its fields', () => {
		const wrapper = makeFormWrapper({
			defaultValues: { name: '', city: '', note: '' },
			validate: {
				name: (value) => (value ? undefined : 'Enter a name.'),
				city: (value) => (value ? undefined : 'Enter a city.'),
				note: (value) => (value ? undefined : 'Enter a note.'),
			},
			validateOn: 'touched',
		})

		const step = ['name', 'city']

		const { result } = renderHook(
			() => ({
				step: useFormStatus(step),
				other: useFormStatus(['note']),
				actions: useFormActions(),
			}),
			{ wrapper },
		)

		expect(result.current.step?.valid).toBe(true)

		act(() => {
			result.current.actions?.setTouched(step)
		})

		expect(result.current.step).toMatchObject({ valid: false, touched: true })

		expect(result.current.other).toMatchObject({ valid: true, touched: false })
	})

	it('keeps its snapshot for a change outside the group and a new names array', () => {
		const wrapper = makeFormWrapper({ defaultValues: { name: 'Ada', city: '' } })

		let renders = 0

		const { result, rerender } = renderHook(
			() => {
				renders++

				return { step: useFormStatus(['name']), actions: useFormActions() }
			},
			{ wrapper },
		)

		const first = result.current.step

		const before = renders

		act(() => {
			result.current.actions?.setValue('city', 'Paris')
		})

		expect(renders).toBe(before)

		expect(result.current.step).toBe(first)

		rerender()

		expect(result.current.step).toBe(first)
	})
})

describe('useFormSelector', () => {
	it('gives a value that comes from more than one field, and follows a change', () => {
		const wrapper = makeFormWrapper({ defaultValues: { first: 'Ada', last: 'Lovelace' } })

		const { result } = renderHook(
			() => ({
				full: useFormSelector((state) => `${state.values.first} ${state.values.last}`),
				actions: useFormActions(),
			}),
			{ wrapper },
		)

		expect(result.current.full).toBe('Ada Lovelace')

		act(() => {
			result.current.actions?.setValue('last', 'Byron')
		})

		expect(result.current.full).toBe('Ada Byron')
	})

	it('does not render again when a new selection matches the last one shallowly', () => {
		const wrapper = makeFormWrapper({ defaultValues: { kind: 'admin', group: 'ops', note: '' } })

		let renders = 0

		const { result } = renderHook(
			() => {
				renders++

				return {
					key: useFormSelector((state) => [state.values.kind, state.values.group]),
					actions: useFormActions(),
				}
			},
			{ wrapper },
		)

		const first = result.current.key

		const before = renders

		act(() => {
			result.current.actions?.setValue('note', 'typed')
		})

		expect(renders).toBe(before)

		expect(result.current.key).toBe(first)

		act(() => {
			result.current.actions?.setValue('group', 'sales')
		})

		expect(result.current.key).toEqual(['admin', 'sales'])
	})

	it('gives one reference for one state when the selection is nested', () => {
		const wrapper = makeFormWrapper({ defaultValues: { from: 1, to: 2 } })

		const { result, rerender } = renderHook(
			() => useFormSelector((state) => ({ range: [state.values.from, state.values.to] })),
			{ wrapper },
		)

		const first = result.current

		expect(first).toEqual({ range: [1, 2] })

		rerender()

		expect(result.current).toEqual({ range: [1, 2] })
	})

	it('uses the equal function that the caller gives', () => {
		const wrapper = makeFormWrapper({ defaultValues: { name: 'Ada' } })

		const { result } = renderHook(
			() => ({
				name: useFormSelector(
					(state) => String(state.values.name),
					(prev, next) => prev.toLowerCase() === next.toLowerCase(),
				),
				actions: useFormActions(),
			}),
			{ wrapper },
		)

		act(() => {
			result.current.actions?.setValue('name', 'ADA')
		})

		expect(result.current.name).toBe('Ada')

		act(() => {
			result.current.actions?.setValue('name', 'Grace')
		})

		expect(result.current.name).toBe('Grace')
	})
})

/** Renders `aria-invalid` from the committed field state, so the DOM shows it only after React commits. */
function InvalidProbe({ name }: { name: string }) {
	const field = useFormField(name)

	return (
		<output data-slot="probe" aria-invalid={field?.errors?.length ? 'true' : undefined}>
			{name}
		</output>
	)
}

describe('Form onInvalidSubmit', () => {
	// A refused submit reaches neither `onSubmit` nor a terminal outcome, so this
	// report is the only signal the attempt happened at all.
	it('reports the failed fields and skips onSubmit and onSettled', async () => {
		const onInvalidSubmit = vi.fn()

		const onSubmit = vi.fn()

		const onSettled = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: '', email: 'ada@example.com' }}
				validate={{ name: (value) => (value ? undefined : 'required') }}
				onSubmit={onSubmit}
				onSettled={onSettled}
				onInvalidSubmit={onInvalidSubmit}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith({ name: ['required'] }, null)

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onSettled).not.toHaveBeenCalled()
	})

	// The clean field validated too, and its entry in the errors map is
	// `undefined`. The payload is the refused partition, so it holds neither the
	// clean field nor an empty issue list.
	it('carries only the fields that failed', async () => {
		const onInvalidSubmit = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: '', email: '' }}
				validate={{
					name: (value) => (value ? undefined : 'required'),
					email: () => undefined,
				}}
				onInvalidSubmit={onInvalidSubmit}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith({ name: ['required'] }, null)
	})

	// The documented use is to scroll to the first error, so the fields must
	// already carry aria-invalid by the time the report lands.
	it('reports after the errors are committed to the DOM', async () => {
		const marked: number[] = []

		const { container } = renderUI(
			<Form
				defaultValues={{ name: '' }}
				validate={{ name: (value) => (value ? undefined : 'required') }}
				onInvalidSubmit={() => marked.push(document.querySelectorAll('[aria-invalid]').length)}
			>
				<InvalidProbe name="name" />
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(marked).toEqual([1])
	})

	it('says nothing when every validator passes', async () => {
		const onInvalidSubmit = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				validate={{ name: (value) => (value ? undefined : 'required') }}
				onSubmit={() => {}}
				onInvalidSubmit={onInvalidSubmit}
			>
				<button type="submit">Submit</button>
			</Form>,
		)

		await submit(container)

		expect(onInvalidSubmit).not.toHaveBeenCalled()
	})
})

describe('Form native validation', () => {
	// A native constraint (`type="url"`, `required`) would stop the submit in the
	// browser before the validators run, so only one field shows its error, and
	// the browser bubble takes the place of the app message.
	it('runs the validators on a value that a native constraint refuses', async () => {
		const user = setupUser()

		const onInvalidSubmit = vi.fn()

		renderUI(
			<Form
				defaultValues={{ url: 'foo', name: '' }}
				validate={{
					url: () => 'That is not a web address.',
					name: (value) => (value ? undefined : 'required'),
				}}
				onInvalidSubmit={onInvalidSubmit}
			>
				<input type="url" defaultValue="foo" aria-label="Website" />
				<button type="submit">Submit</button>
			</Form>,
		)

		await user.click(screen.getByRole('button', { name: 'Submit' }))

		expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith(
			{
				url: ['That is not a web address.'],
				name: ['required'],
			},
			null,
		)
	})

	it('lets the consumer turn native validation back on', () => {
		const { container } = renderUI(
			<Form defaultValues={{}} noValidate={false}>
				<span />
			</Form>,
		)

		expect(getSlot<HTMLFormElement>(container, 'form').noValidate).toBe(false)
	})
})

describe('Form native submit before hydration', () => {
	const serverForm = (html: string) => {
		const host = document.createElement('div')

		host.innerHTML = html

		return host.querySelector('form')
	}

	it('posts the values in the body, not the URL', () => {
		const html = renderToString(
			<Form defaultValues={{ password: '' }}>
				<input type="password" name="password" aria-label="Password" />
			</Form>,
		)

		const form = serverForm(html)

		expect(form?.method).toBe('post')

		expect(form).not.toHaveAttribute('action')
	})

	it('keeps the post when a caller passes an action or a method', () => {
		const html = renderToString(
			// @ts-expect-error The form always posts to its own page.
			<Form defaultValues={{}} action="/elsewhere" method="get">
				<span />
			</Form>,
		)

		const form = serverForm(html)

		expect(form?.method).toBe('post')
	})
})

describe('Form focus during a submit', () => {
	it('keeps the focus on the submit button, which stays enabled', async () => {
		const pending = deferred<void>()

		const { container } = renderUI(
			<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise}>
				<FormSubmit>Save</FormSubmit>
			</Form>,
		)

		const button = getSlot<HTMLButtonElement>(container, 'form-submit')

		button.focus()

		await submit(container)

		// The control: the submit is in flight.
		expect(button).toHaveAttribute('aria-busy', 'true')

		expect(button).toBeEnabled()

		expect(button).toHaveFocus()

		await act(async () => {
			pending.resolve()
		})

		expect(button).toHaveFocus()
	})

	it('keeps the focus on a field that an Enter submits, which stays enabled', async () => {
		const pending = deferred<void>()

		const { container } = renderUI(
			<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise}>
				<Input name="name" aria-label="Name" />
			</Form>,
		)

		const input = screen.getByRole('textbox', { name: 'Name' })

		input.focus()

		await submit(container)

		expect(input).toHaveAttribute('readonly')

		expect(input).toBeEnabled()

		expect(input).toHaveFocus()

		await act(async () => {
			pending.resolve()
		})

		expect(input).toHaveFocus()
	})
})

describe('Form native lock: read-only state', () => {
	it('marks each bare text field aria-readonly while a submit runs, and restores it after', async () => {
		const pending = deferred<void>()

		const { container } = renderUI(
			<Form defaultValues={{}} onSubmit={() => pending.promise}>
				<input aria-label="Text" />
				<textarea aria-label="Notes" />
				<input aria-label="Code" aria-readonly="false" />
				<input type="checkbox" aria-label="Terms" />
			</Form>,
		)

		const field = (name: string) => container.querySelector(`[aria-label="${name}"]`)

		await submit(container)

		expect(field('Text')).toHaveAttribute('aria-readonly', 'true')

		expect(field('Notes')).toHaveAttribute('aria-readonly', 'true')

		expect(field('Code')).toHaveAttribute('aria-readonly', 'true')

		// A check box is not a text field: the lock cancels its click instead.
		expect(field('Terms')).not.toHaveAttribute('aria-readonly')

		await act(async () => {
			pending.resolve()
		})

		expect(field('Text')).not.toHaveAttribute('aria-readonly')

		expect(field('Notes')).not.toHaveAttribute('aria-readonly')

		expect(field('Code')).toHaveAttribute('aria-readonly', 'false')
	})

	// A bound Combobox sets its own mark in a locked scope, and React removes it.
	it('leaves no aria-readonly on a Combobox after the submit ends', async () => {
		const pending = deferred<void>()

		const { container } = renderUI(
			<Form defaultValues={{}} onSubmit={() => pending.promise}>
				<Combobox aria-label="Fruit" displayValue={(value: string) => value}>
					<ComboboxOption value="apple">Apple</ComboboxOption>
				</Combobox>
			</Form>,
		)

		const input = screen.getByRole('combobox')

		await submit(container)

		expect(input).toHaveAttribute('aria-readonly', 'true')

		await act(async () => {
			pending.resolve()
		})

		expect(input).not.toHaveAttribute('aria-readonly', 'true')
	})
})

describe('Form focus on a refused submit', () => {
	const required = (value: unknown) => (value ? undefined : 'required')

	/** A form whose `email` field comes before its `name` field in the document, against the order of `defaultValues`. */
	function renderRefused(props: { onInvalidSubmit?: () => void } = {}) {
		const view = renderUI(
			<Form
				defaultValues={{ name: '', email: '' }}
				validate={{ name: required, email: required }}
				{...props}
			>
				<Field>
					<Label>Email</Label>
					<Input name="email" />
				</Field>
				<Field>
					<Label>Name</Label>
					<Input name="name" />
				</Field>
				<button type="submit">Submit</button>
			</Form>,
		)

		screen.getByRole('button', { name: 'Submit' }).focus()

		return view
	}

	it('moves the focus to the first invalid control in the document', async () => {
		const { container } = renderRefused()

		await submit(container)

		expect(screen.getByRole('textbox', { name: 'Email' })).toHaveFocus()
	})

	it('skips a valid field', async () => {
		const { container } = renderRefused()

		fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
			target: { value: 'ada@example.com' },
		})

		await submit(container)

		expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
	})

	it('goes on to the next control when a control drops the focus', async () => {
		const { container } = renderUI(
			<Form defaultValues={{ email: '', name: '' }} validate={{ email: required, name: required }}>
				<Input name="email" aria-label="Email" onFocus={(event) => event.currentTarget.blur()} />
				<Input name="name" aria-label="Name" />
				<button type="submit">Submit</button>
			</Form>,
		)

		screen.getByRole('button', { name: 'Submit' }).focus()

		await submit(container)

		expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
	})

	it('moves the focus to the first control with a returned issue', async () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ email: 'ada@example.com', name: 'Ada' }}
				onSubmit={async () => ({ fieldErrors: { name: 'taken' } })}
			>
				<Field>
					<Label>Email</Label>
					<Input name="email" />
				</Field>
				<Field>
					<Label>Name</Label>
					<Input name="name" />
				</Field>
				<button type="submit">Submit</button>
			</Form>,
		)

		screen.getByRole('button', { name: 'Submit' }).focus()

		await submit(container)

		expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
	})

	it('moves the focus to a returned issue after the lock lifts', async () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ name: 'Ada' }}
				onSubmit={async () => ({ fieldErrors: { name: 'taken' } })}
			>
				<Field>
					<Label>Name</Label>
					<Input name="name" />
				</Field>
				<button type="submit">Submit</button>
			</Form>,
		)

		const name = screen.getByRole('textbox', { name: 'Name' })

		let readOnlyAtFocus: boolean | undefined

		name.addEventListener('focus', () => {
			readOnlyAtFocus = name.hasAttribute('readonly')
		})

		screen.getByRole('button', { name: 'Submit' }).focus()

		await submit(container)

		expect(name).toHaveFocus()

		expect(readOnlyAtFocus).toBe(false)
	})

	it.each<[string, Pick<FormProps<{ name: string }>, 'validate' | 'onSubmit'>]>([
		['refused', { validate: { name: required } }],
		['returned', { onSubmit: async () => ({ fieldErrors: { name: 'required' } }) }],
	])('describes the control by a %s issue when the focus lands', async (_, props) => {
		const { container } = renderUI(
			<Form defaultValues={{ name: '' }} {...props}>
				<Field name="name">
					<Label>Name</Label>
					<Input />
				</Field>
				<button type="submit">Submit</button>
			</Form>,
		)

		const described = vi.fn()

		screen.getByRole('textbox', { name: 'Name' }).addEventListener('focus', (event) => {
			described(ariaTargets(event.target as Element, 'aria-describedby'))
		})

		screen.getByRole('button', { name: 'Submit' }).focus()

		await submit(container)

		expect(described.mock.calls).toEqual([[[getSlot(container, 'message')]]])
	})

	it('skips an invalid control that does not take the focus', async () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ email: 'ada@example.com', name: 'Ada' }}
				onSubmit={async () => ({ fieldErrors: { email: 'taken', name: 'taken' } })}
			>
				<Field>
					<Label>Email</Label>
					<Input name="email" disabled />
				</Field>
				<Field>
					<Label>Name</Label>
					<Input name="name" />
				</Field>
				<button type="submit">Submit</button>
			</Form>,
		)

		screen.getByRole('button', { name: 'Submit' }).focus()

		await submit(container)

		expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
	})

	/** Submits a form with one refused `field`, whose value is `value`, and gives the element that has the focus. */
	async function refuseField(value: unknown, children: ReactNode) {
		const { container } = renderUI(
			<Form defaultValues={{ field: value }} validate={{ field: () => 'Fix the field.' }}>
				{children}
				<button type="submit">Submit</button>
			</Form>,
		)

		screen.getByRole('button', { name: 'Submit' }).focus()

		await submit(container)

		return { focused: document.activeElement as HTMLElement }
	}

	// A bare control has no id from a Field, a Control, or a prop. It renders an
	// id that it makes, and registers that id.
	it.each<[string, unknown, ReactNode]>([
		['Input', '', <Input key="control" name="field" aria-label="Field" />],
		['Checkbox', false, <Checkbox key="control" name="field" aria-label="Field" />],
		['Switch', false, <Switch key="control" name="field" aria-label="Field" />],
		['Slider', 0, <Slider key="control" name="field" aria-label="Field" />],
		['Rating', 0, <Rating key="control" name="field" aria-label="Field" />],
		['RangeSlider', [0, 100], <RangeSlider key="control" name="field" />],
		['DatePicker', null, <DatePicker key="control" name="field" aria-label="Field" />],
		['ColorPicker', null, <ColorPicker key="control" name="field" aria-label="Field" />],
		[
			'Listbox',
			null,
			<Listbox key="control" name="field" aria-label="Field">
				<div>Option</div>
			</Listbox>,
		],
		[
			'Combobox',
			null,
			<Combobox<string> key="control" name="field" displayValue={(v) => v} aria-label="Field">
				<div>Option</div>
			</Combobox>,
		],
		['TagInput', [], <TagInput key="control" name="field" aria-label="Field" />],
		['SignaturePad', null, <SignaturePad key="control" name="field" aria-label="Field" />],
		['Calendar', null, <Calendar key="control" name="field" />],
		['ColorPanel', null, <ColorPanel key="control" name="field" />],
	])('moves the focus into a bare %s', async (_, value, control) => {
		const { focused } = await refuseField(value, <div data-testid="host">{control}</div>)

		expect(screen.getByTestId('host')).toContainElement(focused)
	})

	it('moves the focus to a control that only its Message binds', async () => {
		const { focused } = await refuseField(
			'',
			<Field>
				<Label>Custom</Label>
				<Input />
				<Message name="field" />
			</Field>,
		)

		expect(focused).toHaveAccessibleName('Custom')
	})

	it('skips a disabled control in a wrapper and focuses the next one in the tab order', async () => {
		function Wrapped() {
			useControlTarget('field', 'wrapper')

			return (
				<div id="wrapper">
					<button type="button" disabled>
						Paste
					</button>
					<input aria-label="Code" />
				</div>
			)
		}

		const { focused } = await refuseField('', <Wrapped />)

		expect(focused).toHaveAccessibleName('Code')
	})

	it('does not move the focus to a field of a filter bar with the same name', async () => {
		await refuseField(
			'',
			<FormFilters aria-label="Filters" defaultValue={{ field: undefined }}>
				<Field>
					<Label>Search</Label>
					<Input name="field" />
				</Field>
			</FormFilters>,
		)

		expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus()
	})

	it('lets an onInvalidSubmit that moves the focus win', async () => {
		const { container } = renderRefused({
			onInvalidSubmit: () => screen.getByRole('button', { name: 'Submit' }).focus(),
		})

		await submit(container)

		expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus()
	})
})

// React sends a synthetic event up the tree of components. A `submit` or a
// `reset` of a form in a portal thus also gets to the Form around the portal. Each Form acts only on the events of its own `<form>`.
describe('Form around a form in a portal', () => {
	function renderNested(inner: ReactNode) {
		const outer = { onSubmit: vi.fn(), onSettled: vi.fn(), onReset: vi.fn() }

		renderUI(
			<Form defaultValues={{ name: '' }} aria-label="Outer" {...outer}>
				{createPortal(inner, document.body)}
			</Form>,
		)

		return { outer, inner: screen.getByRole('form', { name: 'Inner' }) }
	}

	it('does not submit when a Form in the portal submits', async () => {
		const innerSubmit = vi.fn()

		const { outer, inner } = renderNested(
			<Form defaultValues={{ title: '' }} aria-label="Inner" onSubmit={innerSubmit}>
				<input name="title" aria-label="Title" />
			</Form>,
		)

		await act(async () => {
			fireEvent.submit(inner)
		})

		expect(innerSubmit).toHaveBeenCalledTimes(1)

		expect(outer.onSubmit).not.toHaveBeenCalled()

		expect(outer.onSettled).not.toHaveBeenCalled()
	})

	it('does not reset when a Form in the portal resets', () => {
		const innerReset = vi.fn()

		const { outer, inner } = renderNested(
			<Form defaultValues={{ title: '' }} aria-label="Inner" onReset={innerReset}>
				<input name="title" aria-label="Title" />
			</Form>,
		)

		fireEvent.reset(inner)

		expect(innerReset).toHaveBeenCalledTimes(1)

		expect(outer.onReset).not.toHaveBeenCalled()
	})

	it('does not cancel the submit or the reset of a native form in the portal', () => {
		const { outer, inner } = renderNested(<form aria-label="Inner" />)

		expect(fireEvent.submit(inner)).toBe(true)

		expect(fireEvent.reset(inner)).toBe(true)

		expect(outer.onSubmit).not.toHaveBeenCalled()

		expect(outer.onReset).not.toHaveBeenCalled()
	})
})

describe('Form rules', () => {
	it('keeps its actions when validateOn changes, and writes by the new mode', () => {
		const seen = new Set<unknown>()

		function Write() {
			const actions = useFormActions()

			seen.add(actions)

			return (
				<button type="button" onClick={() => actions?.setValue('name', 'a')}>
					Write
				</button>
			)
		}

		const view = (validateOn: 'submit' | 'change') => (
			<Form defaultValues={{ name: '' }} validate={{ name: () => 'No.' }} validateOn={validateOn}>
				<Write />
				<Message name="name" />
			</Form>
		)

		const { rerender } = renderUI(view('submit'))

		fireEvent.click(screen.getByRole('button'))

		expect(screen.queryByText('No.')).toBeNull()

		rerender(view('change'))

		fireEvent.click(screen.getByRole('button'))

		expect(screen.getByText('No.')).toBeInTheDocument()

		expect(seen.size).toBe(1)
	})

	it('checks a write from a layout effect with the rules of its commit', () => {
		function Write({ value }: { value: string }) {
			const actions = useFormActions()

			useLayoutEffect(() => {
				actions?.setValue('name', value)
			}, [actions, value])

			return null
		}

		const view = (issue: string) => (
			<Form defaultValues={{ name: '' }} validate={{ name: () => issue }} validateOn="change">
				<Write value={issue} />
				<Message name="name" />
			</Form>
		)

		const { rerender } = renderUI(view('First.'))

		rerender(view('Second.'))

		expect(screen.getByText('Second.')).toBeInTheDocument()
	})
})
