import type { ReactElement } from 'react'
import { cloneElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AddressInput } from '../../components/address-input'
import { Calendar, CalendarRange } from '../../components/calendar'
import { Checkbox, CheckboxField, CheckboxGroup } from '../../components/checkbox'
import { ColorPanel, ColorPicker } from '../../components/color'
import { Combobox, ComboboxOption } from '../../components/combobox'
import { Control } from '../../components/control'
import { ControlTargetsContext } from '../../components/control/context'
import {
	CreditCardInput,
	CreditCardInputCvv,
	CreditCardInputExpiry,
} from '../../components/credit-card-input'
import { CurrencyInput } from '../../components/currency-input'
import { DateInput } from '../../components/date-input'
import { DatePicker } from '../../components/date-picker'
import { Description, Field, Label, Message } from '../../components/fieldset'
import {
	FileUploadButton,
	FileUploadDrop,
	FileUploadGrid,
	FileUploadInput,
} from '../../components/file-upload'
import { Input } from '../../components/input'
import { Listbox, ListboxOption } from '../../components/listbox'
import { MaskInput } from '../../components/mask-input'
import { NumberInput } from '../../components/number-input'
import {
	PasswordConfirm,
	PasswordConfirmNew,
	PasswordConfirmRepeat,
} from '../../components/password-confirm'
import { PasswordInput } from '../../components/password-input'
import { Radio, RadioGroup } from '../../components/radio'
import { Rating } from '../../components/rating'
import { SearchInput } from '../../components/search-input'
import { SignaturePad } from '../../components/signature-pad'
import { RangeSlider, Slider } from '../../components/slider'
import { Switch, SwitchChoice } from '../../components/switch'
import { TagInput } from '../../components/tag-input'
import { Textarea } from '../../components/textarea'
import { Form, FormFilters } from '../../modules/form'
import { QueryBuilder } from '../../modules/query'
import { Wysiwyg } from '../../modules/wysiwyg'
import { act, bySlot, fireEvent, getSlot, renderUI, screen, waitFor } from '../helpers'
import { setupUser } from '../helpers/setup-user'

const messages = (container: Element) => [
	...container.querySelectorAll<HTMLElement>('[data-slot="message"]'),
]

async function submit(container: Element) {
	await act(async () => {
		fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
	})
}

/** A Form whose submit reports `error` on the field `city`. */
function FailingForm({
	error = 'Unknown city.',
	children,
}: {
	error?: string
	children: ReactElement
}) {
	return (
		<Form
			defaultValues={{ city: 'Oslo', zip: '' }}
			onSubmit={() => ({ fieldErrors: { city: error } })}
		>
			{children}
		</Form>
	)
}

/** A registry that holds each registration of a control under a name. */
function trackTargets() {
	const held: string[] = []

	const targets = {
		register: (name: string) => {
			held.push(name)

			return () => {
				held.splice(held.indexOf(name), 1)
			}
		},
		registerRequired: () => () => {},
		registerMessage: () => () => {},
		setRefusal: () => {},
		holdRefusal: () => {},
		endHeldRefusals: () => {},
	}

	return { held, targets }
}

const CONTROLS: [string, ReactElement<{ name?: string }>][] = [
	['AddressInput', <AddressInput key="c" provider={async () => []} />],
	['Calendar', <Calendar key="c" />],
	['Checkbox', <Checkbox key="c" />],
	[
		'CheckboxGroup',
		<CheckboxGroup key="c">
			<Checkbox value="a" aria-label="A" />
		</CheckboxGroup>,
	],
	['ColorPanel', <ColorPanel key="c" />],
	['ColorPicker', <ColorPicker key="c" defaultOpen />],
	[
		'Combobox',
		<Combobox key="c" defaultOpen>
			<ComboboxOption value="a">A</ComboboxOption>
		</Combobox>,
	],
	['CreditCardInput', <CreditCardInput key="c" />],
	['CreditCardInputCvv', <CreditCardInputCvv key="c" />],
	['CreditCardInputExpiry', <CreditCardInputExpiry key="c" />],
	['CurrencyInput', <CurrencyInput key="c" />],
	['DateInput', <DateInput key="c" />],
	['DatePicker', <DatePicker key="c" defaultOpen />],
	['DatePicker input', <DatePicker key="c" input defaultOpen />],
	['DatePicker range', <DatePicker key="c" range defaultOpen />],
	['DatePicker range input', <DatePicker key="c" range input defaultOpen />],
	['DatePicker relative', <DatePicker key="c" relative defaultOpen />],
	['FileUploadButton', <FileUploadButton key="c" />],
	['FileUploadDrop', <FileUploadDrop key="c" />],
	['FileUploadGrid', <FileUploadGrid key="c" />],
	['FileUploadInput', <FileUploadInput key="c" />],
	['Input', <Input key="c" />],
	[
		'Listbox',
		<Listbox key="c" defaultOpen>
			<ListboxOption value="a">A</ListboxOption>
		</Listbox>,
	],
	['MaskInput', <MaskInput key="c" mask={(raw) => raw} />],
	['NumberInput', <NumberInput key="c" />],
	['PasswordInput', <PasswordInput key="c" />],
	[
		'QueryBuilder',
		<QueryBuilder key="c" fields={[{ name: 'team', label: 'Team', type: 'text' }]} />,
	],
	[
		'RadioGroup',
		<RadioGroup key="c">
			<Radio value="a" aria-label="A" />
		</RadioGroup>,
	],
	['RangeSlider', <RangeSlider key="c" />],
	['Rating', <Rating key="c" />],
	['SearchInput', <SearchInput key="c" />],
	['SignaturePad', <SignaturePad key="c" />],
	['Slider', <Slider key="c" />],
	['Switch', <Switch key="c" />],
	[
		'SwitchChoice',
		<SwitchChoice
			key="c"
			options={[
				{ value: 'a', label: 'A' },
				{ value: 'b', label: 'B' },
			]}
		/>,
	],
	['TagInput', <TagInput key="c" />],
	['Textarea', <Textarea key="c" />],
	['Wysiwyg', <Wysiwyg key="c" />],
]

describe('Field name', () => {
	it.each(CONTROLS)('%s binds the name of the Field one time', async (_name, control) => {
		const { held, targets } = trackTargets()

		renderUI(
			<ControlTargetsContext value={targets}>
				<Field name="city">
					<Label>City</Label>
					{control}
				</Field>
			</ControlTargetsContext>,
		)

		await act(async () => {})

		expect(held).toEqual(['city'])
	})

	it.each(CONTROLS)(
		'%s binds its own name before the name of the Field',
		async (_name, control) => {
			const { held, targets } = trackTargets()

			renderUI(
				<ControlTargetsContext value={targets}>
					<Field name="city">{cloneElement(control, { name: 'zip' })}</Field>
				</ControlTargetsContext>,
			)

			await act(async () => {})

			expect(held).toEqual(['zip'])
		},
	)

	it('gives the value of the field to the boxes of a CheckboxGroup', () => {
		renderUI(
			<Form defaultValues={{ via: ['air'] }} onSubmit={() => {}}>
				<Field name="via">
					<CheckboxGroup>
						<Checkbox value="air" aria-label="Air" />
						<Checkbox value="sea" aria-label="Sea" />
					</CheckboxGroup>
				</Field>
			</Form>,
		)

		fireEvent.click(screen.getByRole('checkbox', { name: 'Sea' }))

		expect(screen.getByRole('checkbox', { name: 'Air' })).toBeChecked()

		expect(screen.getByRole('checkbox', { name: 'Sea' })).toBeChecked()
	})

	it('gives the value of the field to the radios of a RadioGroup', () => {
		renderUI(
			<Form defaultValues={{ plan: 'pro' }} onSubmit={() => {}}>
				<Field name="plan">
					<RadioGroup>
						<Radio value="free" aria-label="Free" />
						<Radio value="pro" aria-label="Pro" />
					</RadioGroup>
				</Field>
			</Form>,
		)

		expect(screen.getByRole('radio', { name: 'Pro' })).toBeChecked()
	})

	it('binds the control, and describes it with the error of the field', async () => {
		const { container } = renderUI(
			<FailingForm>
				<Field name="city">
					<Label>City</Label>
					<Input />
				</Field>
			</FailingForm>,
		)

		const input = screen.getByRole('textbox', { name: 'City' })

		expect(input).toHaveValue('Oslo')

		expect(messages(container)).toHaveLength(0)

		await submit(container)

		expect(messages(container)).toHaveLength(1)

		expect(input).toBeInvalid()

		expect(input).toHaveAccessibleDescription('Unknown city.')
	})

	it('refuses an empty value of a required Field', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ city: '' }} onSubmit={onSubmit}>
				<Field name="city" required>
					<Label>City</Label>
					<Input />
				</Field>
			</Form>,
		)

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		expect(screen.getByRole('textbox')).toBeRequired()

		expect(messages(container)).toHaveLength(1)
	})

	it('lets the name of the control win', () => {
		renderUI(
			<Form defaultValues={{ city: 'Oslo', zip: '0150' }} onSubmit={() => {}}>
				<Field name="city">
					<Input name="zip" />
				</Field>
			</Form>,
		)

		expect(screen.getByRole('textbox')).toHaveValue('0150')
	})

	it('lets the name of a Checkbox win', () => {
		renderUI(
			<Form defaultValues={{ city: false, terms: true }} onSubmit={() => {}}>
				<Field name="city">
					<Checkbox name="terms" aria-label="Terms" />
				</Field>
			</Form>,
		)

		expect(screen.getByRole('checkbox')).toBeChecked()
	})

	it.each([
		['no name', <Message key="m" />],
		['the name of the Field', <Message key="m" name="city" />],
	])('shows the error in the place of a Message with %s', async (_case, message) => {
		const { container } = renderUI(
			<FailingForm>
				<Field name="city">
					<Input aria-label="City" />
					{message}
					<Description>Help</Description>
				</Field>
			</FailingForm>,
		)

		await submit(container)

		expect(messages(container).map((node) => node.textContent)).toEqual(['Unknown city.'])

		expect(getSlot(container, 'message').nextElementSibling).toHaveTextContent('Help')
	})

	it('shows the text of an error Message in place of the error of the field', async () => {
		const { container, rerender } = renderUI(
			<FailingForm>
				<Field name="city">
					<Input aria-label="City" />
					<Message>Offline.</Message>
				</Field>
			</FailingForm>,
		)

		await submit(container)

		expect(messages(container).map((node) => node.textContent)).toEqual(['Offline.'])

		rerender(
			<FailingForm>
				<Field name="city">
					<Input aria-label="City" />
					<Message>{null}</Message>
				</Field>
			</FailingForm>,
		)

		expect(messages(container).map((node) => node.textContent)).toEqual(['Unknown city.'])
	})

	it.each([
		[
			'a warning Message',
			undefined,
			<Message key="m" severity="warning">
				Far away.
			</Message>,
		],
		['a Message with the tone of a warning Field', 'warning', <Message key="m">Far away.</Message>],
	] as const)('keeps the default message next to %s', async (_case, severity, message) => {
		const { container } = renderUI(
			<FailingForm>
				<Field name="city" severity={severity}>
					<Input aria-label="City" />
					{message}
				</Field>
			</FailingForm>,
		)

		await submit(container)

		expect(messages(container).map((node) => node.textContent)).toEqual([
			'Far away.',
			'Unknown city.',
		])
	})

	it('shows the default message again when the Message unmounts', async () => {
		const tree = (own: boolean) => (
			<FailingForm>
				<Field name="city">
					{own && <Message />}
					<Input aria-label="City" />
				</Field>
			</FailingForm>
		)

		const { container, rerender } = renderUI(tree(true))

		await submit(container)

		expect(getSlot(container, 'field').firstElementChild).toHaveTextContent('Unknown city.')

		rerender(tree(false))

		expect(getSlot(container, 'field').lastElementChild).toHaveTextContent('Unknown city.')
	})

	it('takes a Message with the name of a warning Field for the error of the field', async () => {
		const { container } = renderUI(
			<FailingForm>
				<Field name="city" severity="warning">
					<Input aria-label="City" />
					<Message name="city">Far away.</Message>
				</Field>
			</FailingForm>,
		)

		await submit(container)

		expect(messages(container).map((node) => node.textContent)).toEqual(['Unknown city.'])
	})

	it('keeps the default message next to a Message of another field', async () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ city: '', zip: '' }}
				onSubmit={() => ({ fieldErrors: { city: 'Unknown city.', zip: 'Unknown code.' } })}
			>
				<Field name="city">
					<Input aria-label="City" />
					<Message name="zip" />
				</Field>
			</Form>,
		)

		await submit(container)

		expect(messages(container).map((node) => node.textContent)).toEqual([
			'Unknown code.',
			'Unknown city.',
		])
	})

	it('shows no default message while one of two Messages stays', async () => {
		const tree = (both: boolean) => (
			<FailingForm>
				<Field name="city">
					{both && <Message />}
					<Input aria-label="City" />
					<Message />
				</Field>
			</FailingForm>
		)

		const { container, rerender } = renderUI(tree(true))

		await submit(container)

		rerender(tree(false))

		expect(messages(container)).toHaveLength(1)
	})

	it('inherits the required state of a Control', () => {
		renderUI(
			<Control required>
				<Field name="city">
					<Input aria-label="City" />
				</Field>
			</Control>,
		)

		expect(screen.getByRole('textbox')).toBeRequired()
	})

	it('renders no empty message in a warning Field outside a Form', () => {
		const { container } = renderUI(
			<Field name="city" severity="warning">
				<Input aria-label="City" />
			</Field>,
		)

		expect(bySlot(container, 'message')).toBeNull()
	})

	it.each([
		[
			'Control',
			<Control key="c">
				<Input />
			</Control>,
		],
		[
			'Field',
			<Field key="c">
				<Input />
			</Field>,
		],
		[
			'CheckboxField',
			<CheckboxField key="c">
				<Checkbox />
			</CheckboxField>,
		],
		['CalendarRange', <CalendarRange key="c" />],
	])('does not give the name to a control in a nested %s', (_name, control) => {
		const { held, targets } = trackTargets()

		renderUI(
			<ControlTargetsContext value={targets}>
				<Field name="city">{control}</Field>
			</ControlTargetsContext>,
		)

		expect(held).toEqual([])
	})

	it('writes the pick of a Combobox, and not the text of its input', async () => {
		const user = setupUser()

		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form<{ city: string | null }> defaultValues={{ city: null }} onSubmit={onSubmit}>
				<Field name="city">
					<Label>City</Label>
					<Combobox displayValue={(value: string) => value}>
						<ComboboxOption value="Oslo">Oslo</ComboboxOption>
					</Combobox>
				</Field>
			</Form>,
		)

		await user.type(screen.getByRole('combobox'), 'Os')

		await submit(container)

		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ city: null })
	})

	it('reports the text that the input of a DatePicker cannot read', async () => {
		const user = setupUser()

		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form<{ day: Date | null }> defaultValues={{ day: null }} onSubmit={onSubmit}>
				<Field name="day">
					<Label>Day</Label>
					<DatePicker input />
				</Field>
			</Form>,
		)

		await user.type(screen.getByRole('textbox', { name: 'Day' }), '05/01/20')

		await user.tab()

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('reports the text that a typed range of a DatePicker cannot read', async () => {
		const user = setupUser()

		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form<{ days: [Date, Date] | null }> defaultValues={{ days: null }} onSubmit={onSubmit}>
				<Field name="days">
					<Label>Days</Label>
					<DatePicker range input />
				</Field>
			</Form>,
		)

		await user.type(screen.getByRole('textbox', { name: 'Days Start' }), '05012026')

		await user.type(screen.getByRole('textbox', { name: 'Days End' }), '05/0')

		await user.tab()

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('reports an expiry that a CreditCardInputExpiry cannot read', async () => {
		const user = setupUser()

		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ expiry: '' }} onSubmit={onSubmit}>
				<Field name="expiry">
					<CreditCardInputExpiry />
				</Field>
			</Form>,
		)

		await user.type(screen.getByRole('textbox'), '01/20')

		await user.tab()

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('keeps the error of the field next to the refusal text of a TagInput', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Form<{ tags: string[] }> defaultValues={{ tags: [] }} onSubmit={() => {}}>
				<Field name="tags" required>
					<TagInput validate={() => false} invalidMessage="Not a tag." />
				</Field>
			</Form>,
		)

		await submit(container)

		const [error] = messages(container)

		await user.type(screen.getByRole('textbox'), 'x{Enter}')

		expect(messages(container)).toHaveLength(2)

		expect(error).toBeInTheDocument()
	})

	it('compares the two fields of a PasswordConfirm', async () => {
		const user = setupUser()

		renderUI(
			<Form defaultValues={{ password: 'abc', confirm: '' }} onSubmit={() => {}}>
				<PasswordConfirm warning="Not the same.">
					<Field name="password">
						<Label>Password</Label>
						<PasswordConfirmNew />
					</Field>
					<Field name="confirm">
						<Label>Again</Label>
						<PasswordConfirmRepeat />
					</Field>
				</PasswordConfirm>
			</Form>,
		)

		await user.type(screen.getByLabelText('Again'), 'xyz')

		await waitFor(() => expect(screen.getByText('Not the same.')).toBeInTheDocument())
	})

	it('binds a filter of FormFilters', () => {
		renderUI(
			<FormFilters aria-label="Filters" value={{ city: 'Oslo' }} onValueChange={() => {}}>
				<Field name="city">
					<Label>City</Label>
					<Input />
				</Field>
			</FormFilters>,
		)

		expect(screen.getByRole('textbox', { name: 'City' })).toHaveValue('Oslo')
	})
})
