'use client'

import type { ReactNode } from 'react'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from '../../components/dialog'

/** Props for {@link GridManagerDialog}. @internal */
type GridManagerDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	label: ReactNode
	/** The manager the dialog hosts: the column editor or the row-group editor. */
	children: ReactNode
}

/**
 * Controlled {@link Dialog} shell shared by the grid's manager surfaces: a title
 * with the X close at the end of its line, and the manager itself. Each call
 * site owns when it mounts.
 *
 * The shell takes its manager as `children` rather than forwarding each
 * manager's props. A new prop on either editor therefore reaches it from the
 * call site, without passing through here.
 *
 * @internal
 */
export function GridManagerDialog({ open, onOpenChange, label, children }: GridManagerDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogPanel footer={false}>
				<DialogHeader closable>
					<DialogTitle>{label}</DialogTitle>
				</DialogHeader>
				<DialogBody>{children}</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
