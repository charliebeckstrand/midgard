import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Checkbox } from '../../components/checkbox'
import { ColorPicker } from '../../components/color'
import { Combobox } from '../../components/combobox'
import { Control } from '../../components/control'
import { DatePicker } from '../../components/date-picker'
import { FileUploadButton, FileUploadDrop, FileUploadInput } from '../../components/file-upload'
import { Listbox } from '../../components/listbox'
import { Radio, RadioGroup } from '../../components/radio'
import { Rating } from '../../components/rating'
import { SignaturePad } from '../../components/signature-pad'
import { RangeSlider, Slider } from '../../components/slider'
import { Switch, SwitchChoice } from '../../components/switch'
import { TagInput } from '../../components/tag-input'
import { renderUI } from '../helpers'

// Each choice field takes the `invalid` prop of the text fields. It sets the
// validation state on or off, over the bound field and the Control. The test
// reads `aria-invalid` on each element of the field that has it.

const OPTIONS = [
	{ value: 'a', label: 'A' },
	{ value: 'b', label: 'B' },
] as const

const FIELDS: { name: string; render: (invalid: boolean) => ReactElement }[] = [
	{ name: 'Checkbox', render: (invalid) => <Checkbox aria-label="Agree" invalid={invalid} /> },
	{ name: 'Switch', render: (invalid) => <Switch aria-label="On" invalid={invalid} /> },
	{
		name: 'SwitchChoice',
		render: (invalid) => <SwitchChoice aria-label="Mode" options={OPTIONS} invalid={invalid} />,
	},
	{ name: 'Radio', render: (invalid) => <Radio aria-label="A" name="r" invalid={invalid} /> },
	{
		name: 'RadioGroup',
		render: (invalid) => (
			<RadioGroup aria-label="Plan" invalid={invalid}>
				<Radio aria-label="A" name="plan" />
			</RadioGroup>
		),
	},
	{ name: 'Slider', render: (invalid) => <Slider aria-label="Level" invalid={invalid} /> },
	{
		name: 'RangeSlider',
		render: (invalid) => <RangeSlider aria-label="Span" invalid={invalid} />,
	},
	{ name: 'Rating', render: (invalid) => <Rating aria-label="Score" invalid={invalid} /> },
	{
		name: 'Listbox',
		render: (invalid) => (
			<Listbox aria-label="Pick" invalid={invalid}>
				<div>Option</div>
			</Listbox>
		),
	},
	{
		name: 'Combobox',
		render: (invalid) => (
			<Combobox aria-label="Find" invalid={invalid}>
				<div>Option</div>
			</Combobox>
		),
	},
	{ name: 'DatePicker', render: (invalid) => <DatePicker aria-label="Due" invalid={invalid} /> },
	{
		name: 'DatePicker input',
		render: (invalid) => <DatePicker aria-label="Due" input invalid={invalid} />,
	},
	{ name: 'ColorPicker', render: (invalid) => <ColorPicker invalid={invalid} /> },
	{ name: 'SignaturePad', render: (invalid) => <SignaturePad invalid={invalid} /> },
	{ name: 'TagInput', render: (invalid) => <TagInput aria-label="Tags" invalid={invalid} /> },
	{
		name: 'FileUploadButton',
		render: (invalid) => <FileUploadButton invalid={invalid}>Attach</FileUploadButton>,
	},
	{ name: 'FileUploadDrop', render: (invalid) => <FileUploadDrop invalid={invalid} /> },
	{ name: 'FileUploadInput', render: (invalid) => <FileUploadInput invalid={invalid} /> },
]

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
})
