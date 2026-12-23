import { Label } from 'ui/fieldset'
import { Switch, SwitchField } from 'ui/switch'
import type { Control, ControlOption, Controls } from '../../plugin/page-source.ts'
import { ExamplePicker } from './example-picker.tsx'

/** The value of each control of an example, by the prop that it sets. */
export type ControlValues = { readonly [prop: string]: unknown }

/** The start of each control. */
export function readStarts(controls: Controls = {}): ControlValues {
	return Object.fromEntries(Object.entries(controls).map(([prop, { start }]) => [prop, start]))
}

/** The controls that drive an example: a picker for a control with options, and a switch for each other one. */
export function DemoControls({
	controls,
	values,
	onChange,
}: {
	controls: Controls
	values: ControlValues
	onChange: (values: ControlValues) => void
}) {
	return Object.entries(controls).map(([prop, { label, options }]) => {
		const set = (value: unknown) => onChange({ ...values, [prop]: value })

		return options ? (
			<ChoiceControl
				key={prop}
				label={label}
				options={options}
				value={values[prop]}
				onValueChange={set}
			/>
		) : (
			<SwitchField key={prop}>
				<Switch checked={values[prop] === true} onChange={(event) => set(event.target.checked)} />
				<Label>{label}</Label>
			</SwitchField>
		)
	})
}

// The picker keys each option by its JSON, because the start of a control is a
// copy of the value of its option.
function ChoiceControl({
	label,
	options,
	value,
	onValueChange,
}: Pick<Control, 'label'> & {
	options: readonly ControlOption[]
	value: unknown
	onValueChange: (value: unknown) => void
}) {
	return (
		<ExamplePicker
			label={label}
			options={options.map(({ value, ...option }) => ({ ...option, key: JSON.stringify(value) }))}
			value={JSON.stringify(value)}
			onValueChange={(key) => onValueChange(JSON.parse(key))}
		/>
	)
}
