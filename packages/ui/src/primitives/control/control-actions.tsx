'use client'

import type { ComponentProps } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { keepFocusOnPress } from '../focus/focus-press'
import { HeadlessShell } from '../headless/headless-shell'

/** Props for {@link ControlActions}: the standard `span` attributes. @internal */
export type ControlActionsProps = ComponentProps<'span'>

/**
 * A row of controls that belongs to a form control, such as the actions row
 * below a Textarea or a Wysiwyg field, or the actions beside the search field
 * of a CommandPalette. The row and the field are one control to the reader, so
 * a press on a button in the row, or between the controls, does not move the
 * focus. The button still gets the click, and the Tab key still moves the
 * focus to the buttons.
 *
 * @remarks
 * The row cancels the default of such a `mousedown`. A press on another
 * control, such as a `<select>`, keeps its default, because that control opens
 * or takes text on the press. The ControlFrame is a `<span>`, so the row is a
 * `<span>` too. Under `<HeadlessProvider>`, the row renders its children
 * alone, with no element to hold the guard. The consumer owns the structure
 * there, so it cancels the `mousedown` on its own buttons if it needs to.
 *
 * @internal
 */
export function ControlActions({ onMouseDown, children, ...props }: ControlActionsProps) {
	return (
		<HeadlessShell
			data-slot="control-actions"
			data-density="slot"
			{...props}
			onMouseDown={composeEventHandlers(onMouseDown, keepFocusOnPress)}
		>
			{children}
		</HeadlessShell>
	)
}
