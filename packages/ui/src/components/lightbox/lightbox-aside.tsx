'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useEffect, useEffectEvent, useRef } from 'react'
import { cn } from '../../core/cn'
import { useResizeObserver } from '../../hooks/use-resize-observer'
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
 * the content, also when other content comes after it. The photo, the content, and a short child are
 * then in the middle of the screen as one group. A longer child moves the group to the top, and has the
 * space down to the bottom of the screen. Give a long child a scroll of its own. An
 * overlay that opens over the aside takes Escape first.
 */
export function LightboxAside({ className, onClose, children, ref, ...props }: LightboxAsideProps) {
	const handleEscape = useEffectEvent(() => onClose())

	useEffect(() => claimEscape({ view: window, onEscape: handleEscape }), [])

	const asideRef = useRef<HTMLDivElement>(null)

	const setAside = useComposedRefs(ref, asideRef)

	const contentRef = useRef<HTMLDivElement>(null)

	// The photo, the edge, and the content are in layers of their own, and the viewer centers them from this height.
	// It is from the photo to the end of the child, so it includes the content above the aside.
	const measure = () => {
		const content = contentRef.current

		content
			?.closest<HTMLElement>('[data-slot=lightbox]')
			?.style.setProperty('--detail-height', `${content.offsetTop + content.offsetHeight}px`)
	}

	useResizeObserver(contentRef, measure)

	// The aside fills the rest of its box, so its height changes with the content above it.
	useResizeObserver(asideRef, measure)

	return (
		<div {...props} ref={setAside} data-slot="lightbox-aside" className={cn(aside.base, className)}>
			<div ref={contentRef} className={aside.content}>
				{children}
			</div>
		</div>
	)
}
