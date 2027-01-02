'use client'

import type { ComponentProps } from 'react'
import { useEffect, useEffectEvent } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/lightbox'
import { claimEscape } from '../../utilities/layer-stack'

const { aside } = k().detail

/** Props for {@link LightboxAside}. */
export type LightboxAsideProps = ComponentProps<'div'> & {
	/** Called on Escape, which closes the aside before the viewer. Stop the render of the aside. */
	onClose: () => void
}

/**
 * More about the photo, such as a list of tracks. Put it in the `content` of the `details` of a
 * `Lightbox`, and render it only while it shows. The photo and its content
 * then move to make room for it.
 *
 * @remarks It is beside the photo, with the height of the screen, from a width of 56rem up
 * and on a short screen. Its one child is in the middle of that height, with the line of the
 * close button clear above it and the same space clear below it. On any other screen it is under
 * the content, down to the bottom of the screen, also when other content comes after it. Give a long child a scroll of its own. An
 * overlay that opens over the aside takes Escape first.
 */
export function LightboxAside({ className, onClose, ...props }: LightboxAsideProps) {
	const handleEscape = useEffectEvent(() => onClose())

	useEffect(() => claimEscape({ view: window, onEscape: handleEscape }), [])

	return <div {...props} data-slot="lightbox-aside" className={cn(aside, className)} />
}
