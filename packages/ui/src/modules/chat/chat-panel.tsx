'use client'

import type { ReactNode } from 'react'
import type { DialogPanelProps } from '../../components/dialog'
import { Dialog, DialogHeader, DialogPanel, DialogTitle } from '../../components/dialog'

/** Props for {@link ChatPanel}. @internal */
export type ChatPanelProps = {
	/** Whether the panel is open. */
	open: boolean
	/** Fires when Escape, the backdrop, or a close control closes the panel. */
	onOpenChange: (open: boolean) => void
	/** The title of the panel. It names the panel. */
	title: ReactNode
	/**
	 * The width of the Dialog. On a phone, the Dialog fills the width between
	 * its insets at each step. A citation passes `4xl`, because a chart or a map
	 * takes its height from its width. At `4xl`, a map of the US with the title
	 * and the footer fits a screen of 1280 by 720 with no scroll.
	 */
	width?: DialogPanelProps['width']
	/**
	 * The parts of the panel: a `DialogBody`, and a `DialogFooter` where the
	 * panel needs its own actions. A panel with no footer shows the standard
	 * Close button.
	 */
	children: ReactNode
}

/**
 * A Dialog that the chat opens over the page, at each screen width. A citation
 * opens its view in one, and an action opens its form and its review in one.
 * Content that is taller than the screen scrolls in the body of the Dialog.
 *
 * @remarks
 * The panel is modal, so the focus goes into it, and it goes back to the
 * control that opened it on the close.
 *
 * @internal
 */
export function ChatPanel({ open, onOpenChange, title, width, children }: ChatPanelProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogPanel width={width}>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
				</DialogHeader>
				{children}
			</DialogPanel>
		</Dialog>
	)
}
