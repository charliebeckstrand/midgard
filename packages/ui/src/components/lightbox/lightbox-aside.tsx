'use client'

import type { ComponentProps } from 'react'
import { useEffect, useEffectEvent } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/lightbox'
import { claimEscape } from '../../utilities/layer-stack'
import { useLightboxBeside } from './use-lightbox-beside'

const { aside } = k().detail

/** Props for {@link LightboxAside}. */
export type LightboxAsideProps = ComponentProps<'div'> & {
	/**
	 * Whether the aside shows beside the photo. Under the photo it always shows, so keep it in the
	 * render while it is closed.
	 * @defaultValue true
	 */
	open?: boolean
	/** Called on Escape, which closes an open aside beside the photo before the viewer. */
	onClose: () => void
}

/**
 * More about the photo, such as a list of tracks. Put it in the `content` of the `details` of a
 * `Lightbox`.
 *
 * @remarks It is beside the photo, with the height of the screen, from a width of 56rem up
 * and on a short screen. The photo and its content move to make room for it when it opens. Its one
 * child is in the middle of that height, with the line of the close button clear above it and the
 * same space clear below it.
 *
 * On any other screen it is under the content, also when other content comes after it. It then
 * shows from the start: the photo opens at the top of the screen, and the aside has the space down
 * to the bottom. `useLightboxBeside` tells which of the two it is. Give a long child a scroll of
 * its own. An overlay that opens over the aside takes Escape first.
 */
export function LightboxAside({
	className,
	open = true,
	onClose,
	children,
	...props
}: LightboxAsideProps) {
	const beside = useLightboxBeside()

	const handleEscape = useEffectEvent(() => onClose())

	useEffect(() => {
		if (!open || !beside) return

		return claimEscape({ view: window, onEscape: handleEscape })
	}, [open, beside])

	return (
		<div
			{...props}
			data-slot="lightbox-aside"
			data-open={dataAttr(open)}
			className={cn(aside.base, className)}
		>
			<div className={aside.content}>{children}</div>
		</div>
	)
}
