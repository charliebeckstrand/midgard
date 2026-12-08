import type { ComponentType } from 'react'
import { useState } from 'react'
import { Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { Switch, SwitchField } from 'ui/switch'

/** One option of a choice control. */
export type ControlOption<V> = {
	value: V
	label: string
	/** The language of the label, for an option that names a language in that language. */
	lang?: string
	/** Shows the label as code, such as a component name, which is the same in each language. */
	code?: boolean
}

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

/** The prefix of a picker: its label. */
export function FieldLabel({ label }: { label: string }) {
	return <span className="text-zinc-500 select-none dark:text-zinc-400">{label}</span>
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

	const show = (key: string) => {
		const option = options[Number(key)]

		return option ? <OptionText option={option} /> : key
	}

	return (
		<Listbox<string>
			aria-label={label}
			value={String(options.findIndex((option) => Object.is(option.value, value)))}
			displayValue={show}
			prefix={<FieldLabel label={label} />}
			placement="bottom-auto"
			onValueChange={(key) => {
				const option = key === null ? undefined : options[Number(key)]

				if (option) onValueChange(option.value)
			}}
		>
			{options.map((option, index) => (
				<ListboxOption key={String(index)} value={String(index)}>
					<ListboxLabel>
						<OptionText option={option} />
					</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}

// A code label is left-to-right text that no translation changes, as in ui `Code`.
function OptionText({ option }: { option: ControlOption<unknown> }) {
	return option.code ? (
		<span translate="no" dir="ltr">
			{option.label}
		</span>
	) : (
		<span lang={option.lang}>{option.label}</span>
	)
}
