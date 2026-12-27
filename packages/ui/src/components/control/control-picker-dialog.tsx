'use client'

import type { ReactNode } from 'react'
import { PopoverGlassContext, useGlass } from '../../primitives/glass/context'
import type { DialogPanelProps } from '../dialog'
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogPanel, DialogTitle } from '../dialog'

/** Props for {@link ControlPickerDialog}. @internal */
type ControlPickerDialogProps = Omit<DialogPanelProps, 'width' | 'children' | 'footer'> & {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The title of the dialog, which is also its accessible name. */
	label: string
	/** The id of the body, which the trigger names in `aria-controls`. */
	bodyId?: string
	/** The `data-slot` of the body. */
	bodySlot: string
	/** The classes of the body. */
	bodyClassName?: string
	/** The content of the footer row. Without it, the panel has no footer row. */
	footer?: ReactNode
	children: ReactNode
}

/**
 * The panel of a picker on a phone: a Dialog in the middle of the screen in
 * place of the popover, as wide as the content of the picker. The title is the
 * label of the picker, with the X close at the end of its line. The panel takes
 * the glass of the popover that it replaces. Each other prop goes to the
 * `DialogPanel`.
 *
 * @internal
 */
export function ControlPickerDialog({
	open,
	onOpenChange,
	label,
	bodyId,
	bodySlot,
	bodyClassName,
	footer,
	children,
	...panel
}: ControlPickerDialogProps) {
	const glass = useGlass()

	return (
		<PopoverGlassContext value={glass}>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogPanel {...panel} width="auto" footer={false}>
					<DialogHeader closable>
						<DialogTitle>{label}</DialogTitle>
					</DialogHeader>

					<DialogBody>
						<div id={bodyId} data-slot={bodySlot} className={bodyClassName}>
							{children}
						</div>
					</DialogBody>

					{footer === undefined ? null : <DialogFooter>{footer}</DialogFooter>}
				</DialogPanel>
			</Dialog>
		</PopoverGlassContext>
	)
}
