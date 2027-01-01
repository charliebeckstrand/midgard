import type { AddressProvider } from '../../../components/address-input'
import { AddressInput } from '../../../components/address-input'
import { Badge } from '../../../components/badge'
import { Calendar, CalendarSkeleton } from '../../../components/calendar'
import {
	Checkbox,
	CheckboxField,
	CheckboxGroup,
	CheckboxSkeleton,
} from '../../../components/checkbox'
import { Combobox, ComboboxLabel, ComboboxOption } from '../../../components/combobox'
import {
	CreditCardInput,
	CreditCardInputCvv,
	CreditCardInputExpiry,
} from '../../../components/credit-card-input'
import { CurrencyInput } from '../../../components/currency-input'
import { DateInput } from '../../../components/date-input'
import { DatePicker } from '../../../components/date-picker'
import { Field, Label, Message } from '../../../components/fieldset'
import {
	FileUploadButton,
	FileUploadDrop,
	FileUploadGrid,
	FileUploadInput,
} from '../../../components/file-upload'
import { IconButton, IconButtonSkeleton } from '../../../components/icon-button'
import { Input } from '../../../components/input'
import { MaskInput, phoneMask, zipcodeMask } from '../../../components/mask-input'
import { NumberInput } from '../../../components/number-input'
import {
	PasswordConfirm,
	PasswordConfirmNew,
	PasswordConfirmRepeat,
} from '../../../components/password-confirm'
import { PasswordInput } from '../../../components/password-input'
import { PasswordStrength } from '../../../components/password-strength'
import { Radio, RadioCard, RadioField, RadioGroup, RadioSkeleton } from '../../../components/radio'
import { Rating, RatingSkeleton } from '../../../components/rating'
import { SearchInput } from '../../../components/search-input'
import { Select, SelectLabel, SelectOption } from '../../../components/select'
import { SignaturePad } from '../../../components/signature-pad'
import { RangeSlider, Slider, SliderSkeleton } from '../../../components/slider'
import { Switch, SwitchChoice, SwitchField, SwitchSkeleton } from '../../../components/switch'
import { TagInput } from '../../../components/tag-input'
import { Textarea, TextareaSkeleton } from '../../../components/textarea'
import { useFormField } from '../../../modules/form'
import type { Case } from './types'

/** A photo that loads with no request. */
const PHOTO =
	'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%228%22%20height=%228%22/%3E'

// A license-plate mask: uppercase, alphanumeric, grouped 3-4 (mirrors the demo).
function formatLicensePlate(raw: string) {
	const clean = raw
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, '')
		.slice(0, 7)

	return clean.length <= 3 ? clean : `${clean.slice(0, 3)}-${clean.slice(3)}`
}

// Static suggestion provider: the closed AddressInput never hits the network.
const addressProvider: AddressProvider = async () => []

const PLANS = ['starter', 'business', 'enterprise']

const CHANNELS = ['email', 'sms']

/**
 * A RadioGroup of RadioFields in a Field, bound to the form field `name`. A
 * RadioGroup takes no `name` prop, so the group binds as COMPONENTS.md shows.
 */
function BoundRadioGroup({ name }: { name: string }) {
	const field = useFormField(name)

	return (
		<>
			<Label as="span">Plan</Label>
			<RadioGroup>
				{PLANS.map((plan) => (
					<RadioField key={plan}>
						<Radio
							name="plan"
							value={plan}
							checked={field?.value === plan}
							onChange={() => field?.setValue(plan)}
						/>
						<Label>{plan}</Label>
					</RadioField>
				))}
			</RadioGroup>
		</>
	)
}

/** A CheckboxGroup of CheckboxFields in a Field, bound to the form field `name`. */
function BoundCheckboxGroup({ name }: { name: string }) {
	const field = useFormField(name)

	const value = Array.isArray(field?.value) ? (field.value as string[]) : []

	return (
		<>
			<Label as="span">Channels</Label>
			<CheckboxGroup>
				{CHANNELS.map((channel) => (
					<CheckboxField key={channel}>
						<Checkbox
							checked={value.includes(channel)}
							onChange={() => field?.setValue([...value, channel])}
						/>
						<Label>{channel}</Label>
					</CheckboxField>
				))}
			</CheckboxGroup>
		</>
	)
}

/** Inputs & form fields, each in its canonical labeled form. */
export const inputCases: readonly Case[] = [
	{
		name: 'input in field',
		element: (
			<Field key="f">
				<Label>Name</Label>
				<Input />
			</Field>
		),
		textInput: [{ render: (props) => <Input {...props} />, slot: 'input' }],
		touchOnBlur: [{ render: (props) => <Input {...props} />, defaultValue: '', slot: 'input' }],
		writeOnChange: [
			{
				render: (props) => <Input {...props} />,
				defaultValue: '',
				slot: 'input',
				kind: 'text',
			},
		],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Name</Label>
						<Input name={name} />
					</>
				),
				defaultValue: '',
			},
		],
	},
	{
		name: 'input in field (warning)',
		element: (
			<Field key="f" severity="warning">
				<Label>Warning</Label>
				<Input />
				<Message severity="warning">Double-check this value</Message>
			</Field>
		),
	},
	{
		name: 'input in field (success)',
		element: (
			<Field key="f" severity="success">
				<Label>Success</Label>
				<Input />
				<Message severity="success">Looks good</Message>
			</Field>
		),
	},
	{
		name: 'textarea in field',
		element: (
			<Field key="f">
				<Label>Bio</Label>
				<Textarea />
			</Field>
		),
		skeleton: [{ element: <TextareaSkeleton />, absentSlot: 'textarea' }],
		textInput: [{ render: (props) => <Textarea {...props} />, slot: 'textarea' }],
		touchOnBlur: [
			{ render: (props) => <Textarea {...props} />, defaultValue: '', slot: 'textarea' },
		],
		writeOnChange: [
			{
				render: (props) => <Textarea {...props} />,
				defaultValue: '',
				slot: 'textarea',
				kind: 'text',
			},
		],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Bio</Label>
						<Textarea name={name} />
					</>
				),
				defaultValue: '',
			},
		],
	},
	{
		// No explicit id: the Field generates one and both Label and Slider read
		// it from Control context; the label names the range input.
		name: 'slider in field',
		element: (
			<Field key="f">
				<Label>Volume</Label>
				<Slider defaultValue={50} />
			</Field>
		),
		passthrough: [{ render: (props) => <Slider {...props} />, slot: 'slider' }],
		skeleton: [{ element: <SliderSkeleton />, absentSlot: 'slider' }],
		density: [
			{ render: (size) => <Slider size={size} />, slot: 'slider' },
			{ render: (size) => <RangeSlider size={size} />, slot: 'slider-range' },
		],
		touchOnBlur: [{ render: (props) => <Slider {...props} />, defaultValue: 30, slot: 'slider' }],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Volume</Label>
						<Slider name={name} />
					</>
				),
				defaultValue: 0,
			},
			{
				render: ({ name }) => (
					<>
						<Label>Range</Label>
						<RangeSlider name={name} />
					</>
				),
				defaultValue: [0, 100],
			},
		],
	},
	{
		// Two thumbs, each a `slider` that takes its name from the Label and its
		// own hidden text.
		name: 'range slider in field',
		element: (
			<Field key="rs">
				<Label>Price</Label>
				<RangeSlider defaultValue={[20, 80]} labels={['Minimum', 'Maximum']} />
			</Field>
		),
	},
	{
		// The Field's Label names the radiogroup through Control context, so the
		// row carries no `aria-label` of its own here.
		name: 'rating in field',
		element: (
			<Field key="f">
				<Label as="span">How was it?</Label>
				<Rating defaultValue={4} />
			</Field>
		),
		density: [{ render: (size) => <Rating size={size} aria-label="Score" />, slot: 'rating' }],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label as="span">Score</Label>
						<Rating name={name} />
					</>
				),
				defaultValue: 3,
			},
		],
	},
	{
		name: 'rating (read-only)',
		element: <Rating key="r" readOnly value={4.5} />,
		skeleton: [{ element: <RatingSkeleton />, absentSlot: 'rating', placeholders: 5 }],
	},
	{
		name: 'file upload (drop)',
		element: <FileUploadDrop key="fu" />,
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Attachment</Label>
						<FileUploadDrop name={name} />
					</>
				),
				defaultValue: undefined,
			},
		],
	},
	{
		name: 'file upload (photo grid)',
		element: (
			<FileUploadGrid
				key="fug"
				defaultValue={[
					{ key: 'a', url: PHOTO },
					{ key: 'b', url: PHOTO },
				]}
				progress={new Map([['b', 0.5]])}
			/>
		),
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Photos</Label>
						<FileUploadGrid name={name} />
					</>
				),
				defaultValue: undefined,
			},
		],
	},
	{
		name: 'file upload (button)',
		element: <FileUploadButton key="fub" />,
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Attachment</Label>
						<FileUploadButton name={name} />
					</>
				),
				defaultValue: undefined,
			},
			{
				render: ({ name }) => (
					<>
						<Label>Attachment</Label>
						<FileUploadInput name={name} />
					</>
				),
				defaultValue: undefined,
			},
		],
	},
	{
		name: 'checkbox',
		element: (
			<CheckboxGroup aria-label="Terms" key="c">
				<CheckboxField>
					<Checkbox />
					<Label>Accept terms and conditions</Label>
				</CheckboxField>
			</CheckboxGroup>
		),
		skeleton: [{ element: <CheckboxSkeleton />, absentSlot: 'checkbox' }],
		density: [{ render: (size) => <Checkbox size={size} />, slot: 'control' }],
		touchOnBlur: [
			{ render: (props) => <Checkbox {...props} />, defaultValue: false, slot: 'checkbox' },
		],
		writeOnChange: [
			{
				render: (props) => <Checkbox {...props} />,
				defaultValue: false,
				slot: 'checkbox',
				kind: 'toggle',
			},
		],
		formField: [
			{
				render: ({ name }) => <BoundCheckboxGroup name={name} />,
				defaultValue: [],
				invalidFromField: true,
			},
		],
	},
	{
		name: 'switch',
		element: (
			<SwitchField key="s">
				<Label>Notifications</Label>
				<Switch />
			</SwitchField>
		),
		skeleton: [{ element: <SwitchSkeleton />, absentSlot: 'switch' }],
		density: [{ render: (size) => <Switch size={size} />, slot: 'control' }],
		touchOnBlur: [
			{ render: (props) => <Switch {...props} />, defaultValue: false, slot: 'switch' },
		],
		writeOnChange: [
			{
				render: (props) => <Switch {...props} />,
				defaultValue: false,
				slot: 'switch',
				kind: 'toggle',
			},
		],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Notifications</Label>
						<Switch name={name} />
					</>
				),
				defaultValue: false,
			},
			{
				render: ({ name }) => (
					<>
						<Label as="span">Theme</Label>
						<SwitchChoice
							name={name}
							options={[
								{ value: 'light', label: 'Light' },
								{ value: 'dark', label: 'Dark' },
							]}
						/>
					</>
				),
				defaultValue: 'dark',
			},
		],
	},
	{
		// A three-way switch: a named radiogroup of three native radios, whose
		// middle one has the name "Off".
		name: 'switch (three-way)',
		element: (
			<SwitchChoice
				key="sc"
				aria-label="Freight"
				options={[
					{ value: 'ltl', label: 'LTL' },
					{ value: 'tl', label: 'TL' },
				]}
				defaultValue="ltl"
			/>
		),
	},
	{
		// Radios share a name to form a single group; each input is named by its
		// adjacent Label through Control context.
		name: 'radio',
		element: (
			<RadioGroup key="r" aria-label="Plan">
				<RadioField>
					<Radio name="plan" value="starter" defaultChecked />
					<Label>Starter</Label>
				</RadioField>
				<RadioField>
					<Radio name="plan" value="business" />
					<Label>Business</Label>
				</RadioField>
			</RadioGroup>
		),
		skeleton: [{ element: <RadioSkeleton />, absentSlot: 'radio' }],
		density: [{ render: (size) => <Radio size={size} />, slot: 'control' }],
		formField: [
			{
				render: ({ name }) => <BoundRadioGroup name={name} />,
				defaultValue: 'business',
				invalidFromField: true,
			},
		],
	},
	{
		// Radios as cards: the title names each radio, and the description describes it.
		// The badge in the children joins neither.
		name: 'radio card',
		element: (
			<RadioGroup key="rc" aria-label="Role" variant="separated">
				<RadioCard
					name="role"
					value="viewer"
					title="Viewer"
					description="Reads each report."
					defaultChecked
				/>
				<RadioCard name="role" value="editor" title="Editor" description="Changes each report.">
					<Badge color="blue">Most used</Badge>
				</RadioCard>
				<RadioCard name="role" value="owner" title="Owner" description="Manages the team." disabled>
					<span>Only one owner for each team.</span>
				</RadioCard>
			</RadioGroup>
		),
		density: [{ render: (size) => <RadioCard title="Viewer" size={size} />, slot: 'control' }],
	},
	{
		// Icon-only toggle: aria-pressed reflects state, aria-label supplies the
		// accessible name the icon cannot.
		name: 'toggle icon button',
		element: (
			<IconButton
				key="tib"
				pressed={false}
				icon={<svg aria-hidden="true" />}
				pressedIcon={<svg aria-hidden="true" />}
				aria-label="Toggle dark mode"
			/>
		),
		skeleton: [{ element: <IconButtonSkeleton />, absentSlot: 'icon-button' }],
	},
	{
		// Tags edited inline; the composite is named by its Field Label through
		// Control context.
		name: 'tag input',
		element: (
			<Field key="ti">
				<Label>Tags</Label>
				<TagInput defaultValue={['React', 'TypeScript']} placeholder="Add a tag" />
			</Field>
		),
		textInput: [{ render: (props) => <TagInput {...props} />, slot: 'input' }],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Tags</Label>
						<TagInput name={name} />
					</>
				),
				defaultValue: [],
			},
		],
	},
	{
		name: 'calendar',
		element: <Calendar key="ca" />,
		skeleton: [{ element: <CalendarSkeleton />, absentSlot: 'calendar' }],
	},
	{
		// Closed select: the trigger is a button named by its Field Label; the
		// option popover only mounts when opened (covered in the overlays corpus).
		name: 'select in field',
		element: (
			<Field key="sl">
				<Label>Country</Label>
				<Select placeholder="Select a country" displayValue={(value: string) => value}>
					<SelectOption value="United States">
						<SelectLabel>United States</SelectLabel>
					</SelectOption>
					<SelectOption value="Canada">
						<SelectLabel>Canada</SelectLabel>
					</SelectOption>
				</Select>
			</Field>
		),
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Country</Label>
						<Select
							name={name}
							placeholder="Select a country"
							displayValue={(value: string) => value}
						>
							<SelectOption value="Canada">
								<SelectLabel>Canada</SelectLabel>
							</SelectOption>
						</Select>
					</>
				),
				defaultValue: undefined,
			},
		],
	},
	{
		// Closed date picker: the trigger is named by its Field Label; the calendar
		// popover only mounts when opened.
		name: 'date picker in field',
		element: (
			<Field key="dp">
				<Label>Start date</Label>
				<DatePicker />
			</Field>
		),
		textInput: [
			{
				render: ({ placeholder, disabled, autoComplete }) => (
					<DatePicker
						input
						placeholder={placeholder}
						disabled={disabled}
						autoComplete={autoComplete}
					/>
				),
				slot: 'datepicker-input',
				ref: false,
			},
		],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Start date</Label>
						<DatePicker name={name} />
					</>
				),
				defaultValue: undefined,
			},
			{
				render: ({ name }) => (
					<>
						<Label>Stay</Label>
						<DatePicker range name={name} />
					</>
				),
				defaultValue: undefined,
			},
			{
				render: ({ name }) => (
					<>
						<Label>Start date</Label>
						<DatePicker input name={name} />
					</>
				),
				defaultValue: undefined,
			},
			{
				render: ({ name }) => (
					<>
						<Label>Start date</Label>
						<DatePicker relative name={name} />
					</>
				),
				defaultValue: undefined,
			},
		],
	},
	{
		// Bare masked date entry: self-labels with a default aria-label="Date" and
		// advertises numeric input mode; the calendar suffix icon is decorative.
		name: 'date input',
		element: <DateInput key="di" />,
		textInput: [{ render: (props) => <DateInput {...props} />, slot: 'date-input' }],
		touchOnBlur: [
			{ render: (props) => <DateInput {...props} />, defaultValue: undefined, slot: 'date-input' },
		],
	},
	{
		// Same masked input wired to a Field: the Label names it and the default
		// aria-label steps aside.
		name: 'date input in field',
		element: (
			<Field key="dif">
				<Label>Due date</Label>
				<DateInput />
			</Field>
		),
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Due date</Label>
						<DateInput name={name} />
					</>
				),
				defaultValue: undefined,
			},
		],
	},
	{
		// Closed combobox: role=combobox input named by its Field Label, aria-expanded
		// false; the option listbox only mounts when opened (open form lives in the
		// interactive corpus).
		name: 'combobox in field',
		element: (
			<Field key="cb">
				<Label>Assignee</Label>
				<Combobox displayValue={(value: string) => value} placeholder="Select a person">
					<ComboboxOption value="Wade Cooper">
						<ComboboxLabel>Wade Cooper</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
			</Field>
		),
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Assignee</Label>
						<Combobox name={name} displayValue={(value: string) => value}>
							<ComboboxOption value="Wade Cooper">
								<ComboboxLabel>Wade Cooper</ComboboxLabel>
							</ComboboxOption>
						</Combobox>
					</>
				),
				defaultValue: undefined,
			},
		],
	},
	{
		name: 'number input',
		element: (
			<Field key="num">
				<Label>Quantity</Label>
				<NumberInput defaultValue={1} min={0} max={10} />
			</Field>
		),
		textInput: [{ render: (props) => <NumberInput {...props} />, slot: 'number-input' }],
		touchOnBlur: [
			{ render: (props) => <NumberInput {...props} />, defaultValue: 0, slot: 'number-input' },
		],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Quantity</Label>
						<NumberInput name={name} />
					</>
				),
				defaultValue: undefined,
			},
		],
	},
	{
		name: 'currency input',
		element: (
			<Field key="cur">
				<Label>Amount</Label>
				<CurrencyInput defaultValue={1234.56} />
			</Field>
		),
		textInput: [{ render: (props) => <CurrencyInput {...props} />, slot: 'currency-input' }],
		touchOnBlur: [
			{
				render: (props) => <CurrencyInput {...props} />,
				defaultValue: undefined,
				slot: 'currency-input',
			},
		],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Amount</Label>
						<CurrencyInput name={name} />
					</>
				),
				defaultValue: undefined,
			},
		],
	},
	{
		name: 'credit card input',
		element: (
			<Field key="cc">
				<Label>Card number</Label>
				<CreditCardInput placeholder="0000 0000 0000 0000" />
			</Field>
		),
		textInput: [
			{
				render: (props) => <CreditCardInput {...props} />,
				slot: 'credit-card-input',
				autoComplete: 'cc-number',
			},
			{
				render: (props) => <CreditCardInputExpiry {...props} />,
				slot: 'credit-card-input-expiry',
				autoComplete: 'cc-exp',
			},
			{
				render: (props) => <CreditCardInputCvv {...props} />,
				slot: 'credit-card-input-cvv',
				autoComplete: 'cc-csc',
			},
		],
		touchOnBlur: [
			{
				render: (props) => <CreditCardInput {...props} />,
				defaultValue: '',
				slot: 'credit-card-input',
			},
			{
				render: (props) => <CreditCardInputExpiry {...props} />,
				defaultValue: '',
				slot: 'credit-card-input-expiry',
			},
			{
				render: (props) => <CreditCardInputCvv {...props} />,
				defaultValue: '',
				slot: 'credit-card-input-cvv',
			},
		],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Card number</Label>
						<CreditCardInput name={name} />
					</>
				),
				defaultValue: '',
			},
			{
				render: ({ name }) => (
					<>
						<Label>Expiry</Label>
						<CreditCardInputExpiry name={name} />
					</>
				),
				defaultValue: undefined,
			},
			{
				render: ({ name }) => (
					<>
						<Label>Security code</Label>
						<CreditCardInputCvv name={name} />
					</>
				),
				defaultValue: '',
			},
		],
	},
	{
		name: 'mask input, phone preset',
		element: (
			<Field key="ph">
				<Label>Phone</Label>
				<MaskInput mask={phoneMask()} placeholder="(555) 555-5555" />
			</Field>
		),
		textInput: [
			{
				render: (props) => <MaskInput mask={phoneMask()} {...props} />,
				slot: 'mask-input',
				autoComplete: 'tel',
			},
		],
		touchOnBlur: [
			{
				render: (props) => <MaskInput mask={phoneMask()} {...props} />,
				defaultValue: '',
				slot: 'mask-input',
			},
		],
	},
	{
		name: 'mask input, zipcode preset',
		element: (
			<Field key="zip">
				<Label>ZIP</Label>
				<MaskInput mask={zipcodeMask('US')} />
			</Field>
		),
		textInput: [
			{
				render: (props) => <MaskInput mask={zipcodeMask()} {...props} />,
				slot: 'mask-input',
				autoComplete: 'postal-code',
			},
		],
		touchOnBlur: [
			{
				render: (props) => <MaskInput mask={zipcodeMask()} {...props} />,
				defaultValue: '',
				slot: 'mask-input',
			},
		],
	},
	{
		name: 'mask input',
		element: (
			<Field key="mask">
				<Label>License plate</Label>
				<MaskInput mask={formatLicensePlate} placeholder="ABC-1234" />
			</Field>
		),
		textInput: [
			{
				render: (props) => <MaskInput mask={formatLicensePlate} {...props} />,
				slot: 'mask-input',
			},
		],
		touchOnBlur: [
			{
				render: (props) => <MaskInput mask={formatLicensePlate} {...props} />,
				defaultValue: '',
				slot: 'mask-input',
			},
		],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>License plate</Label>
						<MaskInput name={name} mask={formatLicensePlate} />
					</>
				),
				defaultValue: '',
			},
		],
	},
	{
		name: 'search input',
		element: (
			<Field key="search">
				<Label>Search</Label>
				<SearchInput placeholder="Search" />
			</Field>
		),
		textInput: [{ render: (props) => <SearchInput {...props} />, slot: 'search-input' }],
		touchOnBlur: [
			{ render: (props) => <SearchInput {...props} />, defaultValue: '', slot: 'search-input' },
		],
		writeOnChange: [
			{
				render: (props) => <SearchInput {...props} />,
				defaultValue: '',
				slot: 'search-input',
				kind: 'text',
			},
		],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Search</Label>
						<SearchInput name={name} />
					</>
				),
				defaultValue: '',
			},
		],
	},
	{
		name: 'password input',
		element: (
			<Field key="pw">
				<Label>Password</Label>
				<PasswordInput placeholder="Enter password" autoComplete="new-password" />
			</Field>
		),
		textInput: [{ render: (props) => <PasswordInput {...props} />, slot: 'password-input' }],
		formField: [
			{
				render: ({ name }) => (
					<>
						<Label>Password</Label>
						<PasswordInput name={name} />
					</>
				),
				defaultValue: '',
			},
		],
	},
	{
		// Two coupled fields under a wrapper that flags mismatch; each input is
		// named by its own Label.
		name: 'password confirm',
		element: (
			<PasswordConfirm key="pwc" warning="Passwords do not match">
				<Field>
					<Label>Password</Label>
					<PasswordConfirmNew placeholder="Enter password" autoComplete="new-password" />
				</Field>
				<Field>
					<Label>Confirm password</Label>
					<PasswordConfirmRepeat placeholder="Confirm password" autoComplete="new-password" />
				</Field>
			</PasswordConfirm>
		),
	},
	{
		// Strength meter driven by a value; carries its own atomic live region.
		name: 'password strength',
		element: <PasswordStrength key="pws" value="Sup3rSecret!" />,
	},
	{
		// Canvas capture: role="img" plus an aria-label make the surface
		// perceivable and reflect its empty/filled state.
		name: 'signature pad',
		element: <SignaturePad key="sig" aria-label="Signature" />,
	},
	{
		// Closed address autocomplete: combobox input named by its Field Label; the
		// suggestion popover only mounts once a query is typed.
		name: 'address input',
		element: (
			<Field key="addr">
				<Label>Address</Label>
				<AddressInput provider={addressProvider} placeholder="Search address" />
			</Field>
		),
	},
]
