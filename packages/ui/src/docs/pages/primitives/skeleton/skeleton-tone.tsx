import { type ReactNode, useState } from 'react'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import type { PlaceholderProps } from 'ui/placeholder'
import { Flex } from 'ui/structure/flex'

type Tone = NonNullable<PlaceholderProps['variant']>

const TONES: readonly { value: Tone; label: string }[] = [
	{ value: 'solid', label: 'Solid' },
	{ value: 'aurora', label: 'Aurora' },
	{ value: 'halo', label: 'Halo' },
]

/**
 * The tone field of the page. Its value is the `data-skeleton` mark of a box
 * around the examples, so each skeleton on the page takes the tone, in a
 * `Reveal` fallback or not.
 */
export function SkeletonTone({ children }: { children: ReactNode }) {
	const [tone, setTone] = useState<Tone>('solid')

	return (
		<>
			<Flex>
				<Listbox<Tone>
					aria-label="Tone"
					value={tone}
					onValueChange={(value) => setTone(value ?? 'solid')}
					displayValue={(value) => TONES.find((option) => option.value === value)?.label ?? value}
					prefix={<span className="text-zinc-500 select-none dark:text-zinc-400">Tone</span>}
					placement="bottom-auto"
				>
					{TONES.map(({ value, label }) => (
						<ListboxOption key={value} value={value}>
							<ListboxLabel>{label}</ListboxLabel>
						</ListboxOption>
					))}
				</Listbox>
			</Flex>
			<div data-skeleton={tone} className="contents">
				{children}
			</div>
		</>
	)
}
