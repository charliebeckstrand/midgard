import type { MouseEventHandler } from 'react'

/**
 * Props for `ButtonClose` and `ButtonCloseX`: the anchor slot, and the
 * handlers that the close part (`cloneCloseControl`) gives to its child.
 *
 * @internal
 */
export type CloseButtonProps = {
	slot: string
	onClick?: MouseEventHandler
	onMouseDown?: MouseEventHandler
}
