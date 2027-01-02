'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/lightbox'

const { aside } = k().detail

/** Props for {@link LightboxAside}. */
export type LightboxAsideProps = ComponentProps<'div'>

/**
 * More about the photo, such as a list of tracks. Put it in the `content` of the `details` of a
 * `Lightbox`.
 *
 * @remarks It is beside the photo, with the height of the screen, from a width of 56rem up
 * and on a short screen, and the photo and its content leave room for it. Its one
 * child is in the middle of that height, with the line of the close button clear above it and the
 * same space clear below it.
 *
 * On any other screen it is under the content, also when other content comes after it. The photo
 * is then at the top of the screen, and the aside has the space down to the bottom. Give a long
 * child a scroll of its own.
 */
export function LightboxAside({ className, children, ...props }: LightboxAsideProps) {
	return (
		<div {...props} data-slot="lightbox-aside" className={cn(aside.base, className)}>
			<div className={aside.content}>{children}</div>
		</div>
	)
}
