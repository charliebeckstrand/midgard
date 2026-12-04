import { useState } from 'react'
import { Mark, MarkScope } from 'ui/primitives/mark'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { regions } from '../../../data/commerce.ts'

const items = Object.entries(regions).map(([value, label]) => ({ value, label }))

// The notice over the list moves each item down. The mark moves with its item
// and does not travel, because the current item did not change.
export default function LayoutShift({ notice }: { notice: boolean }) {
	const [region, setRegion] = useState('north')

	return (
		<Stack gap="sm" className="max-w-56">
			{notice && <Text tone="muted">Prices in the West region change on June 18.</Text>}
			<MarkScope orientation="vertical">
				<fieldset aria-label="Region">
					<Stack gap="xs">
						{items.map(({ value, label }) => (
							<button
								key={value}
								type="button"
								aria-pressed={region === value}
								onClick={() => setRegion(value)}
								className="relative rounded-lg px-3 py-1.5 pointer-coarse:min-h-11 text-start text-sm font-medium text-zinc-600 outline-offset-2 outline-blue-500 focus-visible:outline-2 aria-pressed:text-zinc-950 dark:text-zinc-400 dark:aria-pressed:text-white"
							>
								{region === value && <Mark />}
								<span className="relative z-1">{label}</span>
							</button>
						))}
					</Stack>
				</fieldset>
			</MarkScope>
		</Stack>
	)
}
