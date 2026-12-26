import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Checkbox } from '../../components/checkbox'
import { ColorPicker } from '../../components/color'
import { Combobox } from '../../components/combobox'
import { Control } from '../../components/control'
import { DatePicker } from '../../components/date-picker'
import {
	FileUploadButton,
	FileUploadDrop,
	FileUploadGrid,
	FileUploadInput,
} from '../../components/file-upload'
import { Listbox } from '../../components/listbox'
import { Radio, RadioGroup } from '../../components/radio'
import { Rating } from '../../components/rating'
import { SignaturePad } from '../../components/signature-pad'
import { RangeSlider, Slider } from '../../components/slider'
import { Switch, SwitchChoice } from '../../components/switch'
import { TagInput } from '../../components/tag-input'
import { Form } from '../../modules/form'
import { fireEvent, getSlot, renderUI } from '../helpers'

// Each choice field takes the `invalid` prop of the text fields. It sets the
// validation state on or off, over the bound field and the Control. The test
// reads `aria-invalid` on each element of the field that has it. A field that
// a Form binds gets its error from a refused submit.

const OPTIONS = [
	{ value: 'a', label: 'A' },
	{ value: 'b', label: 'B' },
] as const

const FIELDS: {
	name: string
	render: (invalid: boolean | undefined, name?: string) => ReactElement
}[] = [
	{
		name: 'Checkbox',
		render: (invalid, name) => <Checkbox aria-label="Agree" name={name} invalid={invalid} />,
	},
	{
		name: 'Switch',
		render: (invalid, name) => <Switch aria-label="On" name={name} invalid={invalid} />,
	},
	{
		name: 'SwitchChoice',
		render: (invalid, name) => (
			<SwitchChoice aria-label="Mode" name={name} options={OPTIONS} invalid={invalid} />
		),
	},
	{ name: 'Radio', render: (invalid) => <Radio aria-label="A" name="r" invalid={invalid} /> },
	{
		name: 'RadioGroup',
		render: (invalid, name) => (
			<RadioGroup aria-label="Plan" name={name} invalid={invalid}>
				<Radio aria-label="A" value="a" />
			</RadioGroup>
		),
	},
	{
		name: 'Slider',
		render: (invalid, name) => <Slider aria-label="Level" name={name} invalid={invalid} />,
	},
	{
		name: 'RangeSlider',
		render: (invalid, name) => <RangeSlider aria-label="Span" name={name} invalid={invalid} />,
	},
	{
		name: 'Rating',
		render: (invalid, name) => <Rating aria-label="Score" name={name} invalid={invalid} />,
	},
	{
		name: 'Listbox',
		render: (invalid, name) => (
			<Listbox aria-label="Pick" name={name} invalid={invalid}>
				<div>Option</div>
			</Listbox>
		),
	},
	{
		name: 'Combobox',
		render: (invalid, name) => (
			<Combobox aria-label="Find" name={name} invalid={invalid}>
				<div>Option</div>
			</Combobox>
		),
	},
	{
		name: 'DatePicker',
		render: (invalid, name) => <DatePicker aria-label="Due" name={name} invalid={invalid} />,
	},
	{
		name: 'DatePicker input',
		render: (invalid, name) => <DatePicker aria-label="Due" input name={name} invalid={invalid} />,
	},
	{ name: 'ColorPicker', render: (invalid, name) => <ColorPicker name={name} invalid={invalid} /> },
	{
		name: 'SignaturePad',
		render: (invalid, name) => <SignaturePad name={name} invalid={invalid} />,
	},
	{
		name: 'TagInput',
		render: (invalid, name) => <TagInput aria-label="Tags" name={name} invalid={invalid} />,
	},
	{
		name: 'FileUploadButton',
		render: (invalid, name) => (
			<FileUploadButton name={name} invalid={invalid}>
				Attach
			</FileUploadButton>
		),
	},
	{
		name: 'FileUploadDrop',
		render: (invalid, name) => <FileUploadDrop name={name} invalid={invalid} />,
	},
	{
		name: 'FileUploadGrid',
		render: (invalid, name) => <FileUploadGrid name={name} invalid={invalid} />,
	},
	{
		name: 'FileUploadInput',
		render: (invalid, name) => <FileUploadInput name={name} invalid={invalid} />,
	},
]

// A Radio carries no Form binding, so a Form gives it no error. Its group binds
// the field.
const BOUND = FIELDS.filter(({ name }) => name !== 'Radio')

function invalidElements(container: HTMLElement): Element[] {
	return [...container.querySelectorAll('[aria-invalid="true"]')]
}

describe('the invalid prop of a choice field', () => {
	it.each(FIELDS)('$name: `invalid` sets the state on', ({ render }) => {
		const { container } = renderUI(render(true))

		expect(invalidElements(container).length).toBeGreaterThan(0)
	})

	it.each(FIELDS)('$name: `invalid={false}` sets the state off over the Control', ({ render }) => {
		const { container } = renderUI(<Control severity="error">{render(false)}</Control>)

		expect(invalidElements(container)).toEqual([])
	})
	describe('over a bound field that has an error', () => {
		/** Renders the field in a Form and refuses a submit, so the field has an error. */
		function renderBound(element: ReactElement) {
			const result = renderUI(
				<Form defaultValues={{ field: null }} validate={{ field: () => 'Required' }}>
					{element}
				</Form>,
			)

			fireEvent.submit(getSlot<HTMLFormElement>(result.container, 'form'))

			return result
		}

		it.each(BOUND)('$name: the error sets the state on', ({ render }) => {
			const { container } = renderBound(render(undefined, 'field'))

			expect(invalidElements(container).length).toBeGreaterThan(0)
		})

		it.each(BOUND)('$name: `invalid={false}` sets the state off', ({ render }) => {
			const { container } = renderBound(render(false, 'field'))

			expect(invalidElements(container)).toEqual([])
		})
	})
})
