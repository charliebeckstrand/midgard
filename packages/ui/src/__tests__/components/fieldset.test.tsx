import { act } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createRef } from 'react'
import { createPortal } from 'react-dom'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import { Combobox, ComboboxOption } from '../../components/combobox'
import { DatePicker } from '../../components/date-picker'
import { Description, Field, Fieldset, Label, Legend, Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import { Listbox } from '../../components/listbox'
import { Rating } from '../../components/rating'
import { Select } from '../../components/select'
import { SignaturePad } from '../../components/signature-pad'
import { RangeSlider } from '../../components/slider'
import { Form, FormFilters, FormFiltersField, FormSubmit, useFormField } from '../../modules/form'
import { useFormValue } from '../../primitives/form/use-form-value'
import {
	bySlot,
	deferred,
	expectAnnouncement,
	fireEvent,
	flushAnnouncer,
	getSlot,
	liveRegion,
	renderUI,
	screen,
} from '../helpers'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'

type SetErrors = { setErrors: (errors: Record<string, string | string[]>) => void }

/**
 * Renders `children` in a Form whose submit sets `errors` on the `name` field,
 * then submits it.
 *
 * @returns The rendered Message.
 */
async function submitWithErrors(errors: string | string[], children: ReactElement, name = 'name') {
	const { container } = renderUI(
		<Form
			defaultValues={{ [name]: '' }}
			onSubmit={(_v, helpers: SetErrors) => {
				helpers.setErrors({ [name]: errors })
			}}
		>
			{children}
			<button type="submit">Submit</button>
		</Form>,
	)

	await act(async () => {
		fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
	})

	return getSlot(container, 'message')
}

describe('Fieldset', () => {
	it('renders with data-slot="fieldset"', () => {
		const { container } = renderUI(<Fieldset>content</Fieldset>)

		const el = bySlot(container, 'fieldset')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('FIELDSET')
	})

	it('passes through HTML attributes', () => {
		const { container } = renderUI(<Fieldset id="test">content</Fieldset>)

		const el = bySlot(container, 'fieldset')

		expect(el).toHaveAttribute('id', 'test')
	})

	it('disables the Control cascade, also for a control that is not form-associated', () => {
		const { container } = renderUI(
			<Fieldset disabled>
				<Field>
					<Label>Signature</Label>
					<SignaturePad />
				</Field>
				<RangeSlider />
			</Fieldset>,
		)

		expect(getSlot(container, 'field')).toHaveAttribute('data-disabled')

		expect(getSlot(container, 'signature-pad-canvas')).toHaveAttribute('aria-disabled', 'true')

		expect(getSlot(container, 'slider-range')).toHaveAttribute('data-disabled')
	})

	it('disables a bare control even when the control passes disabled={false}', () => {
		const { container } = renderUI(
			<Fieldset disabled>
				<RangeSlider disabled={false} />
			</Fieldset>,
		)

		expect(getSlot(container, 'slider-range')).toHaveAttribute('data-disabled')
	})

	it('keeps a nested Fieldset disabled inside a disabled Fieldset, as in HTML', () => {
		const { container } = renderUI(
			<Fieldset disabled>
				<Fieldset disabled={false}>
					<SignaturePad />
				</Fieldset>
			</Fieldset>,
		)

		expect(getSlot(container, 'signature-pad-canvas')).toHaveAttribute('aria-disabled', 'true')
	})

	it('disables the controls of a disabled Form', () => {
		const { container } = renderUI(
			<Form defaultValues={{ sig: null }} disabled>
				<SignaturePad name="sig" />
				<RangeSlider />
			</Form>,
		)

		expect(getSlot(container, 'signature-pad-canvas')).toHaveAttribute('aria-disabled', 'true')

		expect(getSlot(container, 'slider-range')).toHaveAttribute('data-disabled')
	})

	it('locks the Control cascade when readOnly, and leaves a lockable={false} Button live', () => {
		renderUI(
			<Fieldset readOnly>
				<Field>
					<Label>Name</Label>
					<Input defaultValue="Ada" />
				</Field>
				<Input aria-label="Bare" />
				<Button>Add</Button>
				<Button lockable={false}>Edit</Button>
			</Fieldset>,
		)

		const fieldset = screen.getByRole('group')

		// A fieldset has no read-only state, so the prop does not reach the DOM.
		expect(fieldset).not.toHaveAttribute('readonly')

		expect(fieldset).not.toBeDisabled()

		const name = screen.getByRole('textbox', { name: 'Name' })

		expect(name).toBeEnabled()

		expect(name).toHaveAttribute('readonly')

		expect(screen.getByRole('textbox', { name: 'Bare' })).toHaveAttribute('readonly')

		expect(screen.getByRole('button', { name: 'Add' })).toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByRole('button', { name: 'Edit' })).not.toHaveAttribute('aria-disabled')
	})

	it('leaves the aria-readonly marks of the app when the read-only state ends', () => {
		const tree = (readOnly: boolean) => (
			<Fieldset readOnly={readOnly}>
				<Combobox aria-label="Fruit" displayValue={(value: string) => value}>
					<ComboboxOption value="apple">Apple</ComboboxOption>
				</Combobox>
				<input aria-label="Marked" aria-readonly="true" />
			</Fieldset>
		)

		const { rerender } = renderUI(tree(true))

		expect(screen.getByRole('combobox')).toHaveAttribute('aria-readonly', 'true')

		rerender(tree(false))

		expect(screen.getByRole('combobox')).not.toHaveAttribute('aria-readonly', 'true')

		expect(screen.getByRole('textbox', { name: 'Marked' })).toHaveAttribute('aria-readonly', 'true')
	})

	it('keeps a nested Fieldset locked inside a read-only Fieldset', () => {
		renderUI(
			<Fieldset readOnly>
				<Fieldset readOnly={false}>
					<Input aria-label="Name" />
				</Fieldset>
			</Fieldset>,
		)

		expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAttribute('readonly')
	})

	it('keeps the lock of a Form that submits inside a Fieldset with readOnly={false}', async () => {
		const pending = deferred()

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => pending.promise}>
				<Fieldset readOnly={false}>
					<Input name="name" aria-label="Name" />
				</Fieldset>
			</Form>,
		)

		const name = screen.getByRole('textbox', { name: 'Name' })

		// The control: the field is live before the submit.
		expect(name).not.toHaveAttribute('readonly')

		await act(async () => {
			fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
		})

		expect(name).toHaveAttribute('readonly')

		await act(async () => {
			pending.resolve()
		})

		expect(name).not.toHaveAttribute('readonly')
	})

	it('keeps a Form inside a read-only Fieldset locked', () => {
		renderUI(
			<Fieldset readOnly>
				<Form defaultValues={{ name: 'Ada' }} onSubmit={() => {}}>
					<Input name="name" aria-label="Name" />
					<FormSubmit>Save</FormSubmit>
				</Form>
			</Fieldset>,
		)

		expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAttribute('readonly')

		expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true')
	})

	it('keeps a filter bar in a Form inside a read-only Fieldset locked', () => {
		renderUI(
			<Fieldset readOnly>
				<Form defaultValues={{}} onSubmit={() => {}}>
					<FormFilters aria-label="Filters" defaultValue={{ search: undefined }}>
						<FormFiltersField name="search">
							<Input aria-label="Search" />
						</FormFiltersField>
					</FormFilters>
				</Form>
			</Fieldset>,
		)

		expect(screen.getByRole('textbox', { name: 'Search' })).toHaveAttribute('readonly')
	})

	it('keeps a filter bar outside a Form inside a read-only Fieldset locked', () => {
		renderUI(
			<Fieldset readOnly>
				<FormFilters aria-label="Filters" defaultValue={{ search: undefined }}>
					<FormFiltersField name="search">
						<Input aria-label="Search" />
					</FormFiltersField>
				</FormFilters>
			</Fieldset>,
		)

		expect(screen.getByRole('textbox', { name: 'Search' })).toHaveAttribute('readonly')
	})

	// A control with no read-only state leans on the lock of the form contract.
	it('refuses a contract write in a Form inside a read-only Fieldset', () => {
		const { container } = renderUI(
			<Fieldset readOnly>
				<Form defaultValues={{ name: 'Ada' }} onSubmit={() => {}}>
					<ContractWrite name="name" />
					<FieldProbe name="name" />
				</Form>
			</Fieldset>,
		)

		fireEvent.change(getSlot(container, 'contract-write'), { target: { value: 'Grace' } })

		expect(getFieldProbe('name').textContent).toBe('Ada')
	})

	it('refuses a contract write in a filter bar inside a read-only Fieldset', () => {
		const { container } = renderUI(
			<Fieldset readOnly>
				<FormFilters aria-label="Filters" defaultValue={{ search: 'a' }}>
					<ContractWrite name="search" />
					<FieldProbe name="search" />
				</FormFilters>
			</Fieldset>,
		)

		fireEvent.change(getSlot(container, 'contract-write'), { target: { value: 'b' } })

		expect(getFieldProbe('search').textContent).toBe('a')
	})

	// The lock of a scope inside a Form reaches the form contract, as the lock
	// around the Form does.
	it('refuses a contract write in a read-only Fieldset inside a Form', () => {
		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => {}}>
				<Fieldset readOnly>
					<ContractWrite name="name" />
				</Fieldset>
				<FieldProbe name="name" />
			</Form>,
		)

		fireEvent.change(getSlot(container, 'contract-write'), { target: { value: 'Grace' } })

		expect(getFieldProbe('name').textContent).toBe('Ada')
	})

	it('refuses a contract write in a read-only Fieldset inside a filter bar', () => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters" defaultValue={{ search: 'a' }}>
				<Fieldset readOnly>
					<ContractWrite name="search" />
				</Fieldset>
				<FieldProbe name="search" />
			</FormFilters>,
		)

		fireEvent.change(getSlot(container, 'contract-write'), { target: { value: 'b' } })

		expect(getFieldProbe('search').textContent).toBe('a')
	})

	it('refuses a value write, and fires no callback, in a read-only Fieldset inside a Form', () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => {}}>
				<Fieldset readOnly>
					<ValueWrite name="name" onValueChange={onValueChange} />
				</Fieldset>
				<FieldProbe name="name" />
			</Form>,
		)

		fireEvent.change(getSlot(container, 'value-write'), { target: { value: 'Grace' } })

		expect(getFieldProbe('name').textContent).toBe('Ada')

		expect(onValueChange).not.toHaveBeenCalled()
	})

	// The filter bar holds its own fields, so the submit of the Form does not lock them.
	it('leaves a filter bar in a Form live while the Form submits', async () => {
		const pending = deferred()

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => pending.promise}>
				<FormFilters aria-label="Filters" defaultValue={{ search: 'a' }}>
					<FormFiltersField name="search">
						<Input aria-label="Search" />
					</FormFiltersField>
					<ContractWrite name="search" />
					<FieldProbe name="search" />
				</FormFilters>
			</Form>,
		)

		await act(async () => {
			fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
		})

		expect(screen.getByRole('textbox', { name: 'Search' })).not.toHaveAttribute('readonly')

		fireEvent.change(getSlot(container, 'contract-write'), { target: { value: 'b' } })

		expect(getFieldProbe('search').textContent).toBe('b')

		await act(async () => {
			pending.resolve()
		})
	})

	// A Form in a portal of another Form holds its own fields, as a filter bar does.
	it('leaves a Form in a portal of a submitting Form live', async () => {
		const pending = deferred()

		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => pending.promise}>
				{createPortal(
					<Form defaultValues={{ note: 'a' }} onSubmit={() => {}}>
						<Input name="note" aria-label="Note" />
						<ContractWrite name="note" />
						<FieldProbe name="note" />
						<FormSubmit>Save note</FormSubmit>
					</Form>,
					document.body,
				)}
			</Form>,
		)

		await act(async () => {
			fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
		})

		expect(screen.getByRole('textbox', { name: 'Note' })).not.toHaveAttribute('readonly')

		expect(screen.getByRole('button', { name: 'Save note' })).not.toHaveAttribute('aria-disabled')

		fireEvent.change(getSlot(document.body, 'contract-write'), { target: { value: 'b' } })

		expect(getFieldProbe('note').textContent).toBe('b')

		await act(async () => {
			pending.resolve()
		})
	})

	it('keeps a Form in a portal of a Form locked under a read-only Fieldset', () => {
		renderUI(
			<Form defaultValues={{ name: 'Ada' }} onSubmit={() => {}}>
				<Fieldset readOnly>
					{createPortal(
						<Form defaultValues={{ note: 'a' }} onSubmit={() => {}}>
							<Input name="note" aria-label="Note" />
							<ContractWrite name="note" />
							<FieldProbe name="note" />
						</Form>,
						document.body,
					)}
				</Fieldset>
			</Form>,
		)

		expect(screen.getByRole('textbox', { name: 'Note' })).toHaveAttribute('readonly')

		fireEvent.change(getSlot(document.body, 'contract-write'), { target: { value: 'b' } })

		expect(getFieldProbe('note').textContent).toBe('a')
	})

	it('leaves the controls of an enabled Fieldset enabled', () => {
		const { container } = renderUI(
			<Fieldset>
				<SignaturePad />
			</Fieldset>,
		)

		expect(getSlot(container, 'signature-pad-canvas')).not.toHaveAttribute('aria-disabled')
	})
})

describe('Legend', () => {
	it('renders with data-slot="legend"', () => {
		const { container } = renderUI(
			<Fieldset>
				<Legend>Title</Legend>
			</Fieldset>,
		)

		expect(bySlot(container, 'legend')).toBeInTheDocument()

		expect(screen.getByText('Title')).toBeInTheDocument()
	})
})

describe('Field', () => {
	it('marks data-disabled when the disabled prop is set', () => {
		const { container } = renderUI(<Field disabled>content</Field>)

		expect(bySlot(container, 'field')).toHaveAttribute('data-disabled')
	})

	it('marks the control invalid for severity="error" alongside a nested error Message', () => {
		const { container } = renderUI(
			<Field severity="error">
				<Label>Email</Label>
				<Input />
				<Message severity="error">Enter a valid email</Message>
			</Field>,
		)

		const message = bySlot(container, 'message')

		expect(message).toHaveAttribute('data-severity', 'error')

		expect(message).toHaveRole('alert')

		expect(message?.textContent).toBe('Enter a valid email')

		const input = bySlot(container, 'input')

		expect(input).toHaveAttribute('data-invalid')

		expect(input).toHaveAttribute('aria-invalid', 'true')
	})

	it('renders a polite warning Message and data-warning without aria-invalid', () => {
		const { container } = renderUI(
			<Field severity="warning">
				<Label>Field</Label>
				<Input />
				<Message severity="warning">Double-check this value</Message>
			</Field>,
		)

		const message = bySlot(container, 'message')

		expect(message).toHaveAttribute('data-severity', 'warning')

		expect(message).toHaveRole('status')

		const input = bySlot(container, 'input')

		expect(input).toHaveAttribute('data-warning')

		expect(input).not.toHaveAttribute('aria-invalid')

		expect(input).not.toHaveAttribute('data-invalid')
	})

	it('renders a success Message and data-valid without aria-invalid', () => {
		const { container } = renderUI(
			<Field severity="success">
				<Label>Field</Label>
				<Input />
				<Message severity="success">Looks good</Message>
			</Field>,
		)

		const message = bySlot(container, 'message')

		expect(message).toHaveAttribute('data-severity', 'success')

		expect(message).toHaveRole('status')

		const input = bySlot(container, 'input')

		expect(input).toHaveAttribute('data-valid')

		expect(input).not.toHaveAttribute('aria-invalid')
	})

	it.each(['warning', 'success'] as const)(
		'gives a nested Message the %s tone of the Field',
		(severity) => {
			const { container } = renderUI(
				<Field severity={severity}>
					<Input />
					<Message>Check this value</Message>
				</Field>,
			)

			const message = bySlot(container, 'message')

			expect(message).toHaveAttribute('data-severity', severity)

			expect(message).toHaveRole('status')
		},
	)

	it('keeps an explicit Message severity over the Field severity', () => {
		const { container } = renderUI(
			<Field severity="warning">
				<Input />
				<Message severity="success">Looks good</Message>
			</Field>,
		)

		expect(bySlot(container, 'message')).toHaveAttribute('data-severity', 'success')
	})

	it('keeps a form-bound Message on the error tone inside a warning Field', async () => {
		const message = await submitWithErrors(
			'Required',
			<Field severity="warning">
				<Input name="name" />
				<Message name="name" />
			</Field>,
		)

		expect(message).toHaveAttribute('data-severity', 'error')

		expect(message).toHaveTextContent('Required')
	})

	it('renders a bound form field error from a nested Message name', async () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ email: '' }}
				onSubmit={(_v, helpers: SetErrors) => {
					helpers.setErrors({ email: 'required' })
				}}
			>
				<Field>
					<Label>Email</Label>
					<Input name="email" />
					<Message name="email" />
				</Field>
				<button type="submit">Submit</button>
			</Form>,
		)

		expect(bySlot(container, 'message')).toBeNull()

		await act(async () => {
			fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
		})

		expect(getSlot(container, 'message').textContent).toBe('required')

		expect(bySlot(container, 'input')).toHaveAttribute('aria-invalid', 'true')
	})
})

describe('Label', () => {
	it.each(['label', 'span'] as const)('gives its ref the <%s> that it renders', (as) => {
		const ref = createRef<HTMLElement>()

		const { container } = renderUI(
			<Label as={as as 'span'} ref={ref}>
				Name
			</Label>,
		)

		expect(ref.current).toBe(getSlot(container, 'label'))
	})

	it('renders with data-slot="label"', () => {
		const { container } = renderUI(<Label>Name</Label>)

		expect(bySlot(container, 'label')).toBeInTheDocument()

		expect(screen.getByText('Name')).toBeInTheDocument()
	})

	it('points a field label at the control id', () => {
		const { container } = renderUI(
			<Field>
				<Label>Name</Label>
				<Input />
			</Field>,
		)

		const label = getSlot(container, 'label')

		expect(label.tagName).toBe('LABEL')

		expect(label).toHaveAttribute('for', bySlot(container, 'input')?.id)
	})

	it('renders a span with no for attribute, and names the control by its id', () => {
		const { container } = renderUI(
			<Field>
				<Label as="span">Score</Label>
				<Rating />
			</Field>,
		)

		const label = getSlot(container, 'label')

		expect(label.tagName).toBe('SPAN')

		expect(label).not.toHaveAttribute('for')

		expect(bySlot(container, 'rating')).toBeLabelledBy(label)
	})
})

describe('Description', () => {
	it('renders with data-slot="description"', () => {
		const { container } = renderUI(<Description>Help text</Description>)

		expect(bySlot(container, 'description')).toBeInTheDocument()

		expect(screen.getByText('Help text')).toBeInTheDocument()
	})
})

describe('Message', () => {
	it('renders with data-slot="message" and defaults to the error severity', () => {
		const { container } = renderUI(<Message>Required</Message>)

		const el = bySlot(container, 'message')

		expect(el).toBeInTheDocument()

		expect(el).toHaveAttribute('data-severity', 'error')

		expect(screen.getByText('Required')).toBeInTheDocument()
	})

	it('renders the success severity', () => {
		const { container } = renderUI(<Message severity="success">Looks good</Message>)

		expect(bySlot(container, 'message')).toHaveAttribute('data-severity', 'success')

		expect(screen.getByText('Looks good')).toBeInTheDocument()
	})

	it('renders the warning severity politely', () => {
		const { container } = renderUI(<Message severity="warning">Heads up</Message>)

		const el = bySlot(container, 'message')

		expect(el).toHaveAttribute('data-severity', 'warning')

		expect(el).toHaveRole('status')

		expect(screen.getByText('Heads up')).toBeInTheDocument()
	})

	it('does not mark the control invalid for a manually nested error Message', () => {
		// A nested <Message> is presentational: it links to the control via
		// aria-describedby but never drives the ring or aria-invalid. The invalid
		// state comes from <Field severity>, an explicit invalid, or a form binding.
		const { container } = renderUI(
			<Field>
				<Label>Name</Label>
				<Input />
				<Message>Required</Message>
			</Field>,
		)

		const input = getSlot(container, 'input')

		const message = getSlot(container, 'message')

		expect(input).not.toHaveAttribute('aria-invalid')

		expect(input).not.toHaveAttribute('data-invalid')

		expect(input.getAttribute('aria-describedby')).toBe(message.id)
	})

	it('does not mark the control invalid for a success Message', () => {
		const { container } = renderUI(
			<Field>
				<Label>Name</Label>
				<Input />
				<Message severity="success">Looks good</Message>
			</Field>,
		)

		expect(bySlot(container, 'input')).not.toHaveAttribute('aria-invalid')
	})

	it('respects an explicit id when provided', () => {
		const { container } = renderUI(<Message id="m1">oops</Message>)

		expect(bySlot(container, 'message')).toHaveAttribute('id', 'm1')
	})

	it('renders nothing when bound to a form field that has no error', () => {
		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }}>
				<Message name="name">fallback</Message>
			</Form>,
		)

		expect(bySlot(container, 'message')).toBeNull()
	})

	it('renders the form field error when bound and the field has an error', async () => {
		const message = await submitWithErrors('required', <Message name="name">fallback</Message>)

		expect(message.textContent).toBe('required')
	})

	it('lists every field error when bound with the all prop', async () => {
		const message = await submitWithErrors(
			['Too short', 'Required'],
			<Message name="name" all>
				fallback
			</Message>,
		)

		// The `<div>` holds the id, and a plain list sits inside it. A form-bound
		// message is not a live region.
		expect(message.tagName).toBe('DIV')

		expect(message).not.toHaveAttribute('role')

		const list = message.querySelector('ul')

		expect(list).not.toHaveAttribute('role')

		expect(list?.querySelectorAll('li')).toHaveLength(2)

		expect(message.textContent).toContain('Too short')

		expect(message.textContent).toContain('Required')
	})

	it('renders a single error as a paragraph even with the all prop', async () => {
		const message = await submitWithErrors(
			'Required',
			<Message name="name" all>
				fallback
			</Message>,
		)

		expect(message.tagName).toBe('P')

		expect(message.textContent).toBe('Required')
	})

	it('forwards a consumer attribute to the multi-error list', async () => {
		const message = await submitWithErrors(
			['Too short', 'Required'],
			<Message name="name" all data-testid="errors">
				fallback
			</Message>,
		)

		expect(message.tagName).toBe('DIV')

		// §3.9: the list branch spreads the consumer props that the paragraph
		// branch spreads, so a second error does not drop a native attribute.
		expect(message).toHaveAttribute('data-testid', 'errors')
	})

	it('keeps a consumer role off the multi-error list', async () => {
		const message = await submitWithErrors(
			['Too short', 'Required'],
			<Message name="name" all role="alert">
				fallback
			</Message>,
		)

		expect(message.tagName).toBe('DIV')

		// §3.9: `role` is load-bearing, so a form-bound message stays out of the
		// live regions.
		expect(message).not.toHaveAttribute('role')
	})

	it('renders a form-bound error with no live role, as a description of the control', async () => {
		const message = await submitWithErrors(
			'Required',
			<Field>
				<Input name="name" />
				<Message name="name" />
			</Field>,
		)

		// The focus move of the refused submit speaks the error, so the message
		// does not also start an alert.
		expect(message).not.toHaveAttribute('role')

		const input = getSlot(document.body, 'input')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(input.getAttribute('aria-describedby')).toBe(message.id)
	})

	it.each(['warning', 'success'] as const)(
		'announces an unbound %s Message that mounts after its Field',
		async (severity) => {
			const { rerender } = renderUI(
				<Field>
					<Input />
				</Field>,
			)

			await flushAnnouncer()

			expect(liveRegion()?.textContent ?? '').toBe('')

			rerender(
				<Field>
					<Input />
					<Message severity={severity}>Did you mean example.com?</Message>
				</Field>,
			)

			await expectAnnouncement('Did you mean example.com?')
		},
	)

	it('stays silent for a polite Message that mounts with its Field', async () => {
		renderUI(
			<Field>
				<Input />
				<Message severity="warning">Double-check this value</Message>
			</Field>,
		)

		await flushAnnouncer()

		expect(liveRegion()?.textContent ?? '').toBe('')
	})

	it('does not route an unbound error Message through the announcer', async () => {
		const { rerender } = renderUI(
			<Field>
				<Input />
			</Field>,
		)

		rerender(
			<Field>
				<Input />
				<Message>Required</Message>
			</Field>,
		)

		await flushAnnouncer()

		// `role="alert"` announces on insertion.
		expect(liveRegion()?.textContent ?? '').toBe('')
	})

	it('keeps the alert role when a consumer supplies one', () => {
		const { container } = renderUI(<Message role="note">Required</Message>)

		// §3.9: `role` is load-bearing, so the assertive live region survives.
		expect(bySlot(container, 'message')).toHaveRole('alert')
	})

	it('renders verbatim children for the success variant inside a form', () => {
		const { container } = renderUI(
			<Form defaultValues={{ name: 'Ada' }}>
				<Message severity="success" name="name">
					Looks good
				</Message>
			</Form>,
		)

		expect(bySlot(container, 'message')?.textContent).toBe('Looks good')
	})
})

describe('Field aria-describedby', () => {
	it('points the input at a rendered Description', () => {
		const { container } = renderUI(
			<Field>
				<Label>Email</Label>
				<Input />
				<Description>We never share it.</Description>
			</Field>,
		)

		const input = getSlot(container, 'input')

		const description = getSlot(container, 'description')

		expect(description.id).toBeTruthy()

		expect(input).toBeDescribedBy(description)
	})

	it('references both the Description and the error Message, description first', () => {
		const { container } = renderUI(
			<Field>
				<Input />
				<Description>Hint</Description>
				<Message>Required</Message>
			</Field>,
		)

		const input = getSlot(container, 'input')

		const description = getSlot(container, 'description')

		const message = getSlot(container, 'message')

		expect((input.getAttribute('aria-describedby') ?? '').split(' ')).toEqual([
			description.id,
			message.id,
		])
	})

	it('omits aria-describedby when no Description or Message is rendered', () => {
		const { container } = renderUI(
			<Field>
				<Input />
			</Field>,
		)

		expect(bySlot(container, 'input')).not.toHaveAttribute('aria-describedby')
	})

	it.each([
		['false', false],
		['true', true],
		['an empty string', ''],
	])('renders no error Message and no aria-describedby for %s children', (_, children) => {
		const { container } = renderUI(
			<Field>
				<Input />
				<Message>{children}</Message>
			</Field>,
		)

		expect(container.querySelector('[role="alert"]')).toBeNull()

		expect(bySlot(container, 'input')).not.toHaveAttribute('aria-describedby')
	})

	it('references a rendered warning Message', () => {
		const { container } = renderUI(
			<Field>
				<Input />
				<Message severity="warning">Double-check this value</Message>
			</Field>,
		)

		const message = getSlot(container, 'message')

		expect(bySlot(container, 'input')).toBeDescribedBy(message)
	})

	it('references a warning Message by its explicit id', () => {
		const { container } = renderUI(
			<Field>
				<Input />
				<Message id="hint" severity="warning">
					Double-check this value
				</Message>
			</Field>,
		)

		expect(bySlot(container, 'input')).toHaveAttribute('aria-describedby', 'hint')
	})

	it('does not reference a success Message (feedback, not a field description)', () => {
		const { container } = renderUI(
			<Field>
				<Input />
				<Message severity="success">Looks good</Message>
			</Field>,
		)

		expect(bySlot(container, 'input')).not.toHaveAttribute('aria-describedby')
	})

	it('merges a consumer-supplied aria-describedby ahead of the field ids', () => {
		const { container } = renderUI(
			<Field>
				<Input aria-describedby="external" />
				<Description>Hint</Description>
			</Field>,
		)

		const input = getSlot(container, 'input')

		const description = getSlot(container, 'description')

		expect(input).toHaveAttribute('aria-describedby', `external ${description.id}`)
	})
})

describe('Field aria-describedby: composite triggers', () => {
	const cases: Array<[string, React.ReactNode, string]> = [
		[
			'Listbox',
			<Listbox key="lb">
				<div>Option</div>
			</Listbox>,
			'listbox-button',
		],
		[
			'Combobox',
			<Combobox key="cb">
				<div>Option</div>
			</Combobox>,
			'combobox-input',
		],
		[
			'Select',
			<Select key="sel">
				<div>Option</div>
			</Select>,
			'listbox-button',
		],
		['DatePicker', <DatePicker key="dp" />, 'datepicker-button'],
	]

	for (const [name, node, triggerSlot] of cases) {
		it(`points the ${name} trigger at a rendered Description`, () => {
			const { container } = renderUI(
				<Field>
					{node}
					<Description>Hint</Description>
				</Field>,
			)

			const trigger = getSlot(container, triggerSlot)

			const description = getSlot(container, 'description')

			expect(description.id).toBeTruthy()

			expect(trigger).toBeDescribedBy(description)
		})
	}
})

/** A bound input with no read-only state. Only the lock of the form contract refuses its write. */
function ContractWrite({ name }: { name: string }) {
	const field = useFormField(name)

	return (
		<input
			data-slot="contract-write"
			value={String(field?.value ?? '')}
			onChange={(event) => field?.setValue(event.target.value)}
		/>
	)
}

/** A bound value control with no read-only state. Only the lock of `useFormValue` refuses its write. */
function ValueWrite({
	name,
	onValueChange,
}: {
	name: string
	onValueChange: (value: string | null) => void
}) {
	const { value, setValue } = useFormValue<string>(name, { onValueChange })

	return (
		<input
			data-slot="value-write"
			value={value ?? ''}
			onChange={(event) => setValue(event.target.value)}
		/>
	)
}
