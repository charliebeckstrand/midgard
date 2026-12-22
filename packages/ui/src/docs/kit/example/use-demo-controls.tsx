import type { ComponentType } from 'react'
import { useState } from 'react'
import { Label } from 'ui/fieldset'
import { Switch, SwitchField } from 'ui/switch'
import type { PickerOption } from './example-picker.tsx'
import { ExamplePicker } from './example-picker.tsx'

/** One option of a choice control. */
export type ControlOption<V> = Pick<PickerOption, 'label' | 'lang' | 'code'> & { value: V }

/**
 * A control that drives an example. A boolean gets a switch, and each other
 * value gets a picker of its `options`.
 */
export type DemoControl<V> = [V] extends [boolean]
	? { label: string; start: V }
	: { label: string; start: V; options: readonly ControlOption<V>[] }

/**
 * The controls of an example, by the prop of the example that each one sets.
 * Each prop gets a control, so no prop of the example is left with no value.
 */
export type DemoControls<P> = { [K in keyof P]-?: DemoControl<P[K]> }

/**
 * The example and its controls. An example with props needs `controls`, and an
 * example with no props takes none.
 */
export type ControlledBy<P> = keyof P extends never
	? { of: ComponentType<P>; controls?: never }
	: { of: ComponentType<P>; controls: DemoControls<P> }

type AnyControl = {
	label: string
	start: unknown
	options?: readonly ControlOption<unknown>[]
}

/**
 * The values of the controls of an example, from the `start` of each control,
 * and the controls that change them.
 */
export function useDemoControls<P>(controls: DemoControls<P> | undefined) {
	const entries = Object.entries(controls ?? {}) as [string, AnyControl][]

	const [values, setValues] = useState<Record<string, unknown>>(() =>
		Object.fromEntries(entries.map(([prop, control]) => [prop, control.start])),
	)

	const set = (prop: string, value: unknown) => setValues((prev) => ({ ...prev, [prop]: value }))

	const nodes =
		entries.length === 0
			? undefined
			: entries.map(([prop, control]) =>
					control.options ? (
						<ChoiceControl
							key={prop}
							control={control as AnyControl & { options: readonly ControlOption<unknown>[] }}
							value={values[prop]}
							onValueChange={(value) => set(prop, value)}
						/>
					) : (
						<SwitchField key={prop}>
							<Switch
								checked={values[prop] === true}
								onChange={(event) => set(prop, event.target.checked)}
							/>
							<Label>{control.label}</Label>
						</SwitchField>
					),
				)

	return { values: values as P, nodes }
}

// The picker keys each option by its index, so an option value can be any value.
function ChoiceControl({
	control,
	value,
	onValueChange,
}: {
	control: AnyControl & { options: readonly ControlOption<unknown>[] }
	value: unknown
	onValueChange: (value: unknown) => void
}) {
	const { label, options } = control

	return (
		<ExamplePicker
			label={label}
			options={options.map(({ value: _, ...option }, index) => ({ ...option, key: String(index) }))}
			value={String(options.findIndex((option) => Object.is(option.value, value)))}
			onValueChange={(key) => onValueChange(options[Number(key)]?.value)}
		/>
	)
}
