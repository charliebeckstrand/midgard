import { Copy, Pencil, Trash } from 'lucide-react'
import type { ContextMenuItem } from 'ui/context-menu'
import { ContextMenu } from 'ui/context-menu'
import { Text } from 'ui/text'

const items: ContextMenuItem[] = [
	{ key: 'rename', label: 'Rename', icon: <Pencil /> },
	{ key: 'duplicate', label: 'Duplicate', icon: <Copy /> },
	{ key: 'delete', label: 'Delete', icon: <Trash />, disabled: true },
]

export default function WithActions() {
	return (
		<ContextMenu aria-label="File actions" items={items}>
			{/* biome-ignore lint/a11y/useSemanticElements: a fieldset is a form part, and the box holds no field. */}
			<div
				role="group"
				aria-label="quarterly-report.pdf"
				// biome-ignore lint/a11y/noNoninteractiveTabindex: the box holds no control, so a keyboard opens the menu from the box.
				tabIndex={0}
				className="flex items-center justify-center rounded-lg border border-dashed border-zinc-300 px-10 py-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-600 focus-visible:focus-hue dark:border-zinc-700 dark:focus-visible:outline-focus-500"
			>
				<Text className="select-none">quarterly-report.pdf</Text>
			</div>
		</ContextMenu>
	)
}
