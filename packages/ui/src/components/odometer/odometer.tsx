'use client'

import type { ComponentProps } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { useLocale } from '../../providers/locale/context'
import { integerFormat } from '../../utilities/format-number'
import { useOdometerAnimatedValue } from './use-odometer-animated-value'

/** Props for {@link Odometer}: the target `value`, tween `duration`, and a display `formatValue`, plus native `<span>` attributes. */
export type OdometerProps = {
	/** The target number. A change tweens the readout from the current figure to this one. */
	value: number
	/**
	 * Tween length in milliseconds. A running tween keeps its length, and a new
	 * `duration` applies to the next `value`. A change to `0` or less snaps a
	 * running tween.
	 * @defaultValue 800
	 */
	duration?: number
	/**
	 * The least distance that each tween covers. A target nearer than this to
	 * the current figure starts its tween this far from the target, on the side
	 * of the current figure, so a small change still rolls. When that start
	 * has the other sign from the target, the tween starts on the other side of
	 * the target. A running tween keeps its start, and a new `minChange`
	 * applies to the next `value`. Reduced motion and a `duration` of `0` or
	 * less go to the target with no start.
	 * @defaultValue 0
	 */
	minChange?: number
	/**
	 * Formats the numeric value for display.
	 * @defaultValue Rounds to an integer and applies the grouping of the `<LocaleProvider>` locale.
	 */
	formatValue?: (value: number) => string
} & Omit<ComponentProps<'span'>, 'children'>

/**
 * A number that rolls to each new value over `duration`. Assistive tech reads
 * only the settled target, as text.
 *
 * @remarks
 * Client-only (`'use client'`): the tween runs in an effect, so server and first
 * client render show the raw `value` and animation begins after mount. The
 * tweened digits are `aria-hidden`, and a visually hidden copy holds the settled
 * target, so assistive tech reads the final figure as text, not every frame.
 * The root takes no role and is never a live region, and a consumer `role` or
 * `aria-live` does not change that. The root has no role, so ARIA does not let
 * it take an `aria-label`: put a label in the text around the readout.
 * When the OS asks for reduced motion, or `duration` is `0` or less, the
 * readout goes to the target with no tween (WCAG 2.3.3).
 */
export function Odometer({
	value,
	duration = 800,
	minChange,
	formatValue,
	className,
	// Dropped, so a consumer role cannot make the root a live region.
	role: _role,
	// Dropped, so a consumer aria-live cannot make the root a live region.
	'aria-live': _ariaLive,
	...props
}: OdometerProps) {
	const display = useOdometerAnimatedValue({ value, duration, minChange })

	const { locale } = useLocale()

	const integer = integerFormat(locale)

	// `|| 0` turns a negative zero into zero, so a value such as -0.3 prints `0`, not `-0`.
	const format = formatValue ?? ((next: number) => integer(Math.round(next) || 0))

	const displayRef = useRef<HTMLSpanElement>(null)

	// React renders the first text only, and never changes it. The effect writes
	// each later text, so a frame of the tween causes no render. It runs after
	// each render, so a new `formatValue` or locale shows at once.
	const [firstText] = useState(() => format(display.get()))

	useLayoutEffect(() => {
		const write = (latest: number) => {
			if (displayRef.current) displayRef.current.textContent = format(latest)
		}

		write(display.get())

		return display.on('change', write)
	})

	return (
		// The settled target is text in a visually hidden copy, not a live region;
		// a live region announces each intermediate tween value.
		<span data-slot="odometer" className={cn('tabular-nums', className)} {...props}>
			<span ref={displayRef} data-slot="odometer-display" aria-hidden="true">
				{firstText}
			</span>
			<span data-slot="odometer-value" className="sr-only">
				{format(value)}
			</span>
		</span>
	)
}
