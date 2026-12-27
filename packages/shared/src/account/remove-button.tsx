'use client'

import { Trash } from 'lucide-react'
import { Button } from 'ui/button'
import { useConfirm } from 'ui/confirm'
import { Icon } from 'ui/icon'

type RemoveButtonProps = {
	/** The accessible name, such as "Remove your password". */
	label: string
	/** The question of the confirmation. */
	title: string
	/** What the removal changes, in the confirmation. */
	description: string
	/** Whether the removal of the item is in progress. A loading button keeps the focus. */
	loading: boolean
	autoFocus?: boolean
	/** Runs after the user confirms. */
	onRemove: () => void
}

/** The trash icon at the end of a list item. It asks for confirmation before it removes the item. */
export function RemoveButton({
	label,
	title,
	description,
	loading,
	autoFocus,
	onRemove,
}: RemoveButtonProps) {
	const confirm = useConfirm()

	return (
		<Button
			variant="plain"
			color="red"
			size="sm"
			aria-label={label}
			loading={loading}
			autoFocus={autoFocus}
			onClick={async () => {
				const confirmed = await confirm({
					title,
					description,
					confirm: { label: 'Remove', color: 'red' },
				})

				if (confirmed) onRemove()
			}}
		>
			<Icon icon={<Trash />} />
		</Button>
	)
}
