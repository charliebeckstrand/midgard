import type { ReactNode } from 'react'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'

/** Props for {@link DetailsDialog}. */
type DetailsDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The facts of the record or pressing. */
	children: ReactNode
}

/** The facts of the open record, over the viewer. The record and its tracks stay as they are. */
export function DetailsDialog({ open, onOpenChange, children }: DetailsDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogPanel width="md" footer={false}>
				<DialogHeader closable>
					<DialogTitle>Record details</DialogTitle>
				</DialogHeader>

				<DialogBody>{children}</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
