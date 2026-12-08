'use client'

import type { ReactNode } from 'react'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { PanelClose } from '../../primitives/panel/panel-close'
import type { ButtonProps } from '../button'
import { Button } from '../button'

/** Props for {@link CommandPaletteClose}: the non-anchor {@link ButtonProps} branch minus `href`. */
export type CommandPaletteCloseProps = {
	/** The fill style of the button. @defaultValue 'soft' */
	variant?: ButtonProps['variant']
	/** The label of the button. @defaultValue `'Close'`, in the language of the reader. */
	children?: ReactNode
} & Omit<ButtonProps & { href?: never }, 'href' | 'variant' | 'children'>

/**
 * Button that closes the enclosing {@link CommandPalette}, with a text label.
 * The palette has no footer row by default, and the X close beside its search
 * field closes it. Put this button in a `footer` to add a labeled close next to
 * your own actions.
 *
 * @remarks The label is "Close" and the variant is `soft` when you do not set
 * them. The caller `onClick` runs first, then the palette closes. A press on
 * the button does not move the focus. The button stays live in a locked scope,
 * such as a submitting form.
 */
export function CommandPaletteClose({
	variant = 'soft',
	children,
	...props
}: CommandPaletteCloseProps) {
	const intl = useIntl()

	// `PanelClose` closes the palette after the caller `onClick`, also when the
	// caller calls `preventDefault()`, because the close is the activation that
	// this button exists to do (CONVENTIONS.md §3.9, the first case).
	return (
		<PanelClose>
			<Button
				// A close writes no field, so a locked scope, such as a submitting form,
				// leaves it live.
				lockable={false}
				data-slot="command-palette-close"
				variant={variant}
				{...props}
				type="button"
			>
				{children ?? intl.formatMessage(intlMessages.close)}
			</Button>
		</PanelClose>
	)
}
