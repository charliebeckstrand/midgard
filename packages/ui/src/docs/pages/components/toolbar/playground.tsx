import { Italic, LetterB, TextAlignEnd, TextAlignStart, Underline } from 'lucide-react'
import { useState } from 'react'
import { IconButton } from 'ui/icon-button'
import type { ToolbarProps } from 'ui/toolbar'
import { Toolbar, ToolbarSeparator } from 'ui/toolbar'

const alignments = [
	{ value: 'start', label: 'Align left', icon: <TextAlignStart /> },
	{ value: 'end', label: 'Align right', icon: <TextAlignEnd /> },
]

export default function ToolbarPlayground({
	orientation = 'horizontal',
}: Pick<ToolbarProps, 'orientation'>) {
	const [align, setAlign] = useState('start')

	// A tooltip opens across the axis of the toolbar, so it does not cover the
	// next button.
	const tooltip = {
		content: true,
		placement: orientation === 'vertical' ? 'right' : 'top',
	} as const

	return (
		<Toolbar orientation={orientation} aria-label="Formatting">
			<IconButton
				icon={<LetterB />}
				aria-label="Bold"
				variant="plain"
				defaultPressed={false}
				tooltip={tooltip}
			/>
			<IconButton
				icon={<Italic />}
				aria-label="Italic"
				variant="plain"
				defaultPressed={false}
				tooltip={tooltip}
			/>
			<IconButton
				icon={<Underline />}
				aria-label="Underline"
				variant="plain"
				defaultPressed={false}
				tooltip={tooltip}
			/>
			<ToolbarSeparator />
			{alignments.map((alignment) => (
				<IconButton
					key={alignment.value}
					icon={alignment.icon}
					aria-label={alignment.label}
					variant="plain"
					pressed={align === alignment.value}
					onPressedChange={() => setAlign(alignment.value)}
					tooltip={tooltip}
				/>
			))}
		</Toolbar>
	)
}
