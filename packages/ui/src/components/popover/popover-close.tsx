'use client'

import type { MouseEventHandler, ReactElement } from 'react'
import { cloneCloseControl } from '../../primitives/trigger/trigger-element'
import { ButtonClose } from '../button/button-close'
import { usePopoverContext } from './context'

/** Props for {@link PopoverClose}: one clickable child, or none for the standard Close button. */
export type PopoverCloseProps = {
	children?: ReactElement<{ onClick?: MouseEventHandler }>
}

/**
 * A control that closes the enclosing {@link Popover}. With no child, it
 * renders the standard Close button, which stays live in a locked scope, such
 * as a submitting form. With one child, a click on the child closes the
 * popover, and the child's own `onClick` runs first. A press on the control
 * does not move the focus, so a focused field keeps its ring until the close.
 * Focus then goes back to the trigger, as after a close by Escape.
 */
export function PopoverClose({ children }: PopoverCloseProps) {
	const { close } = usePopoverContext()

	return cloneCloseControl(children ?? <ButtonClose slot="popover-close" />, close)
}
