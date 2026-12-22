import type { ReactNode } from 'react'
import { Listbox, ListboxDescription, ListboxLabel, ListboxOption, ListboxText } from 'ui/listbox'
import { Flex } from 'ui/structure/flex'

/** One option of an {@link ExamplePicker}. */
export type PickerOption = {
	/** The name of the option in the picker, which no other option has. */
	key: string
	label: string
	/** The language of the label, for an option that names a language in that language. */
	lang?: string
	/** Shows the label as code, such as `16/9` or a component name, which is the same in each language. */
	code?: boolean
	/** The text under the label. */
	description?: string
	/** The content after the label, such as a badge. */
	suffix?: ReactNode
}

/** The label of a field or a control, in the prefix of its input. */
export function FieldLabel({ label }: { label: string }) {
	return <span className="text-zinc-500 select-none dark:text-zinc-400">{label}</span>
}

/**
 * The picker of a choice over an example: a field of a playground, or a
 * control of an example that the reader drives. Its label is in its prefix, so
 * a row of pickers takes one line.
 */
export function ExamplePicker({
	label,
	options,
	value,
	className,
	onValueChange,
}: {
	label: string
	options: readonly PickerOption[]
	/** The key of the selected option. */
	value: string
	className?: string
	/** Fires with the key of the option that the reader selects. */
	onValueChange: (key: string) => void
}) {
	return (
		<Listbox<string>
			aria-label={label}
			value={value}
			displayValue={(key) => {
				const option = options.find((candidate) => candidate.key === key)

				return option ? <OptionText option={option} /> : key
			}}
			prefix={<FieldLabel label={label} />}
			placement="bottom-auto"
			className={className}
			onValueChange={(key) => {
				if (key !== null) onValueChange(key)
			}}
		>
			{options.map((option) => (
				<ListboxOption key={option.key} value={option.key}>
					<Flex gap="sm" align={option.description === undefined ? undefined : 'start'}>
						{option.description === undefined ? (
							<ListboxLabel>
								<OptionText option={option} />
							</ListboxLabel>
						) : (
							<ListboxText>
								<ListboxLabel>
									<OptionText option={option} />
								</ListboxLabel>
								<ListboxDescription>{option.description}</ListboxDescription>
							</ListboxText>
						)}
						{option.suffix}
					</Flex>
				</ListboxOption>
			))}
		</Listbox>
	)
}

// A code label is left-to-right text that no translation changes, as in ui `Code`.
function OptionText({ option: { label, lang, code } }: { option: PickerOption }) {
	if (code) {
		return (
			<span translate="no" dir="ltr">
				{label}
			</span>
		)
	}

	return lang === undefined ? label : <span lang={lang}>{label}</span>
}
