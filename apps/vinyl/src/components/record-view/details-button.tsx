'use client'

import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { IconButton } from 'ui/icon-button'

/** Props for {@link DetailsButton}. */
export type DetailsButtonProps = {
	/** The facts of the record or pressing. */
	children: ReactNode
}

/**
 * The button for the facts of the open record, in the corner of the viewer. They open in a dialog
 * over the viewer, so the record and its tracks stay as they are. On a phone the facts follow the
 * tracks, so the button does not show.
 */
export function DetailsButton({ children }: DetailsButtonProps) {
	const [open, setOpen] = useState(false)

	return (
		<>
			<IconButton
				variant="flush"
				aria-label="Record details"
				aria-haspopup="dialog"
				icon={Info}
				className="hidden lightbox-beside:flex"
				onClick={() => setOpen(true)}
			/>

			<Dialog open={open} onOpenChange={setOpen}>
				<DialogPanel width="md" footer={false}>
					<DialogHeader closable>
						<DialogTitle>Record details</DialogTitle>
					</DialogHeader>

					<DialogBody>{children}</DialogBody>
				</DialogPanel>
			</Dialog>
		</>
	)
}
