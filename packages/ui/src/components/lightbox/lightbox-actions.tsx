'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/lightbox'

const { actions } = k().detail

/** Props for {@link LightboxActions}. */
export type LightboxActionsProps = ComponentProps<'div'>

/**
 * A row of icon buttons for the photo, such as its menu, beside the close button of the viewer.
 * Put it in the `content` of the `details` of a `Lightbox`, after the title.
 *
 * @remarks It takes no room in the content, and it stays in its place when the photo moves to
 * make room for an aside. Give each button `variant="flush"`. Put no positioned element between
 * this row and the `content`.
 */
export function LightboxActions({ className, ...props }: LightboxActionsProps) {
	return <div {...props} data-slot="lightbox-actions" className={cn(actions, className)} />
}
