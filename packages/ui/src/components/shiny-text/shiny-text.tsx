'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/shiny-text'

/** Props for {@link ShinyText}; tunes the sweep animation and gradient colors atop a `<span>`. */
export type ShinyTextProps = {
	/**
	 * Runs the sweep. Set `false` to park the shine off-screen, so only the base color shows.
	 * @defaultValue true
	 */
	animate?: boolean
	/**
	 * The inline edge that the shine sweeps toward. `start` moves it to the left
	 * in a left-to-right layout and to the right in a right-to-left layout. `end`
	 * moves it the other way.
	 * @defaultValue 'start'
	 */
	direction?: 'start' | 'end'
	/**
	 * The time of one sweep, in milliseconds.
	 * @defaultValue 2000
	 */
	duration?: number
	/**
	 * Base text color; any CSS color. The default is zinc-600, and zinc-400 in
	 * dark mode.
	 * @defaultValue 'var(--shiny-text-color)'
	 */
	color?: string
	/**
	 * Highlight color swept across the text; any CSS color. The default is
	 * zinc-950, and white in dark mode.
	 * @defaultValue 'var(--shiny-text-shine)'
	 */
	shineColor?: string
	/**
	 * Gradient angle in degrees.
	 * @defaultValue 120
	 */
	spread?: number
} & Omit<ComponentProps<'span'>, 'color'>

/**
 * Text masked by a gradient whose highlight sweeps across it on a loop.
 *
 * @remarks
 * A CSS animation drives the sweep (`animate-shiny-text` in `ui/tailwind.css`).
 * The class is behind `motion-safe:`, so ShinyText renders static text under
 * reduced motion (WCAG 2.3.3).
 *
 * The sweep runs from the first paint, also in the server markup. Off screen
 * it pauses, and it goes on from the same position when the text comes back.
 * Chromium paints an animated background in each frame also off screen, so a
 * paused sweep saves that work.
 *
 * The span keeps its gradient in print (`print-color-adjust: exact`). The
 * glyphs are transparent, so a print with no background graphics otherwise
 * shows no text.
 *
 * The sweep moves toward the logical edge that `direction` names, so it
 * mirrors in a right-to-left layout.
 *
 * The six tuning props are deliberate. No app consumes this component, and
 * its demo exercises every one of them. A decorative surface earns its knobs,
 * but the zero-usage rule deleted `delay`, `yoyo`, `pauseOnHover`, and `sweep`.
 *
 * @see {@link ShinyTextSkeleton} for the loading placeholder.
 */
export function ShinyText({
	animate = true,
	direction = 'start',
	duration = 2000,
	color = 'var(--shiny-text-color)',
	shineColor = 'var(--shiny-text-shine)',
	spread = 120,
	ref,
	className,
	children,
	style,
	...props
}: ShinyTextProps) {
	// An infinite loop runs on every frame. Off screen nobody sees it, so it
	// pauses. The sweep runs until the observer reports, so the server render
	// and the hydration render agree. The observer reports each change, also a
	// text that mounts off screen, which `useInView` does not report.
	const own = useRef<HTMLSpanElement>(null)

	const [offScreen, setOffScreen] = useState(false)

	// A text with no sweep watches nothing.
	useEffect(() => {
		const text = own.current

		if (!animate || !text) return

		const observer = new IntersectionObserver(([entry]) => {
			if (entry) setOffScreen(!entry.isIntersecting)
		})

		observer.observe(text)

		return () => observer.disconnect()
	}, [animate])

	const composedRef = useComposedRefs(ref, own)

	const sweep = k.sweep[direction]

	return (
		<span
			ref={composedRef}
			data-slot="shiny-text"
			className={cn(
				'inline-block bg-clip-text text-transparent',
				// The gradient alone paints the transparent glyphs. A print with no
				// background graphics drops it, so the span keeps its background in print.
				'[print-color-adjust:exact]',
				'[--shiny-text-color:var(--color-zinc-600)] dark:[--shiny-text-color:var(--color-zinc-400)]',
				// A white shine erases the glyphs on a light page, so the light shine is dark.
				'[--shiny-text-shine:var(--color-zinc-950)] dark:[--shiny-text-shine:var(--color-white)]',
				// At rest the shine is past the edge where the sweep starts.
				sweep.rest,
				animate && sweep.run,
				className,
			)}
			{...props}
			style={{
				...style,
				backgroundImage: `linear-gradient(${spread}deg, ${color} 0%, ${color} 35%, ${shineColor} 50%, ${color} 65%, ${color} 100%)`,
				backgroundSize: '200% auto',
				animationDuration: `${duration}ms`,
				animationPlayState: offScreen ? 'paused' : style?.animationPlayState,
			}}
		>
			{children}
		</span>
	)
}
