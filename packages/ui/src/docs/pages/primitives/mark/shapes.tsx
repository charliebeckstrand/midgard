import { useState } from 'react'
import { Button } from 'ui/button'
import { Mark, MarkScope } from 'ui/primitives/mark'
import { Flex } from 'ui/structure/flex'
import { regions } from '../../../data/commerce.ts'

// Each item gives its mark another form with `className`: the fill of a
// Button, the fill of a rounded Button, an outline, and an underline. The mark
// travels from the box of the last mark. Its position, its width, and its
// corners move in one motion, and the form of the next item paints from the
// start. The outline and the underline are borders of a clear mark that fills
// its item. A solid bar scales up from the box of the last mark, so it covers
// the labels on the way. A Button is a stacking context, so its label paints
// over the mark (`relative z-1`). While the mark travels, its Button goes under
// the others (`has-data-traveling:-z-1`) in a group that is `isolate`.
const ITEM = 'has-data-traveling:-z-1 aria-pressed:text-zinc-950 dark:aria-pressed:text-white'

const forms = {
	north: { button: '', mark: 'rounded-[inherit]' },
	south: { button: 'rounded-full', mark: 'rounded-[inherit]' },
	east: {
		button: '',
		mark: 'rounded-[inherit] bg-transparent ring-2 ring-inset ring-zinc-950 dark:bg-transparent dark:ring-white',
	},
	west: {
		button: '',
		mark: 'rounded-none border-b-2 border-zinc-950 bg-transparent dark:border-white dark:bg-transparent',
	},
} satisfies Record<keyof typeof regions, { button: string; mark: string }>

export default function Shapes() {
	const [region, setRegion] = useState('north')

	return (
		<MarkScope>
			<fieldset aria-label="Region" className="isolate">
				<Flex gap="xs" wrap>
					{Object.entries(forms).map(([value, form]) => {
						const label = regions[value as keyof typeof regions]

						return (
							<Button
								key={value}
								variant="plain"
								aria-pressed={region === value}
								onClick={() => setRegion(value)}
								className={`${form.button} ${ITEM}`}
							>
								{region === value && <Mark className={form.mark} />}
								<span className="relative z-1">{label}</span>
							</Button>
						)
					})}
				</Flex>
			</fieldset>
		</MarkScope>
	)
}
