import { ArrowDownUp, Download, EyeOff, Pin } from 'lucide-react'
import type { ContextMenuEntry } from 'ui/context-menu'
import { ContextMenu } from 'ui/context-menu'
import { Text } from 'ui/text'
import { PointerHint } from '../../../kit/pointer-hint.tsx'

const entries: ContextMenuEntry[] = [
	{
		key: 'sort',
		label: 'Sort',
		icon: <ArrowDownUp />,
		items: [
			{ key: 'ascending', label: 'Ascending' },
			{ key: 'descending', label: 'Descending' },
		],
	},
	{
		key: 'pin',
		label: 'Pin',
		icon: <Pin />,
		items: [
			{ key: 'left', label: 'To the left' },
			{ key: 'right', label: 'To the right' },
		],
	},
	{ key: 'hide', label: 'Hide column', icon: <EyeOff /> },
	{ separator: true },
	{
		key: 'export',
		label: 'Export',
		icon: <Download />,
		items: [
			{ key: 'csv', label: 'CSV' },
			{ key: 'excel', label: 'Excel' },
		],
	},
]

export default function Submenus() {
	return (
		<ContextMenu items={entries} aria-label="Column actions">
			{/* biome-ignore lint/a11y/useSemanticElements: a fieldset is a form part, and the box holds no field. */}
			<div
				role="group"
				aria-label="Column"
				// biome-ignore lint/a11y/noNoninteractiveTabindex: the box holds no control, so a keyboard opens the menu from the box.
				tabIndex={0}
				className="flex items-center justify-center rounded-lg border border-dashed border-zinc-300 px-10 py-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-600 focus-visible:focus-hue dark:border-zinc-700 dark:focus-visible:outline-focus-500"
			>
				<Text tone="muted" className="select-none">
					<PointerHint mouseText="Right-click here" touchText="Press and hold here" />
				</Text>
			</div>
		</ContextMenu>
	)
}
