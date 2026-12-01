'use client'

import type { ComponentProps, KeyboardEvent } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import { k } from '../../recipes/kata/splitter'
import type { Orientation } from '../../types/orientation'
import { clamp } from '../../utilities/clamp'
import { hasBrowserModifier } from '../../utilities/modifier-keys'

/**
 * The way on screen that the value of a {@link Splitter} grows. `start` and
 * `end` are the ends of the axis that the splitter moves on: up and down, or
 * the inline start and end, which mirror in a right-to-left layout. `left` and
 * `right` are fixed, for a vertical splitter on an edge that does not mirror,
 * such as the edge of a sheet docked to a physical side.
 *
 * @internal
 */
export type SplitterGrowth = 'start' | 'end' | 'left' | 'right'

/** Props for {@link Splitter}. @internal */
export type SplitterProps = Omit<
	ComponentProps<'hr'>,
	| 'children'
	| 'role'
	| 'tabIndex'
	| 'aria-label'
	| 'aria-orientation'
	| 'aria-valuenow'
	| 'aria-valuemin'
	| 'aria-valuemax'
	| 'aria-valuetext'
	| 'aria-controls'
> & {
	/** The accessible name of the splitter. */
	label: string
	/** The line that the splitter draws, which is not the axis it moves on. */
	orientation: Orientation
	/** The size that the splitter sets, in the unit of `min` and `max`. */
	value: number
	/** The smallest size that the splitter can set. */
	min?: number
	/**
	 * The largest size that the splitter can set. Omit it when the size has no
	 * maximum. The splitter then reports `Number.MAX_SAFE_INTEGER`, so the value
	 * stays in its range. Without a maximum, the ARIA default of 100 applies, and
	 * a value such as a width of 320 pixels is out of range. Give `valueText` too,
	 * because a percentage of that range means nothing to the reader.
	 */
	max?: number
	/** The value in words, such as a width in pixels, when the number alone is not clear. */
	valueText?: string
	/** The id of the pane that the splitter sizes, which is the primary pane of the splitter. */
	controls?: string
	/** How far one arrow press moves the value. */
	step: number
	/**
	 * How far one Shift+arrow, PageUp, or PageDown press moves the value.
	 * @defaultValue `step`, for a splitter whose step is already coarse.
	 */
	pageStep?: number
	/**
	 * The way on screen that the value grows. See {@link SplitterGrowth}.
	 * @defaultValue `'end'`: the pane before the splitter grows as the splitter moves down or toward the inline end.
	 */
	grows?: SplitterGrowth
	/** Receives the value that a key sets, in the range of `min` and `max`. */
	onValueChange: (value: number) => void
}

/** The keys are the activation of the splitter, so a handler before them cannot cancel them. */
const alwaysResize = { checkForDefaultPrevented: false }

/** The two arrows of the axis that a splitter moves on: the one toward the start, then the one toward the end. */
const ARROWS = {
	vertical: ['ArrowLeft', 'ArrowRight'],
	horizontal: ['ArrowUp', 'ArrowDown'],
} as const satisfies Record<Orientation, readonly [string, string]>

/** What a {@link Splitter} reads to resolve a key. @internal */
type SplitterKeys = {
	orientation: Orientation
	value: number
	min: number | undefined
	max: number | undefined
	step: number
	pageStep: number
	grows: SplitterGrowth
}

/**
 * The value that a key sets, before the clamp into the range, or `null` for a
 * key that does not move the splitter. An arrow across the axis does not move
 * it. Home and End set the bounds. A bound that is not given moves one page
 * step toward it.
 *
 * @internal
 */
function splitterKeyValue(
	event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'currentTarget'>,
	{ orientation, value, min, max, step, pageStep, grows }: SplitterKeys,
): number | null {
	switch (event.key) {
		case 'PageUp':
			return value + pageStep
		case 'PageDown':
			return value - pageStep
		case 'Home':
			return min ?? value - pageStep
		case 'End':
			return max ?? value + pageStep
	}

	const physical = grows === 'left' || grows === 'right'

	// A horizontal arrow on an edge that mirrors comes in the reading order.
	const key = physical ? event.key : logicalArrowKey(event.key, event.currentTarget)

	const [back, ahead] = ARROWS[orientation]

	if (key !== back && key !== ahead) return null

	const toEnd = grows === 'end' || grows === 'right'

	const distance = event.shiftKey ? pageStep : step

	return (key === ahead) === toEnd ? value + distance : value - distance
}

/**
 * A focusable window splitter: an `<hr>` with a tab stop, a name, an
 * orientation, a value, and the keys. Each resize handle renders one, and
 * gives it the gesture and the grip, which it draws as the `::after` of the
 * splitter.
 *
 * The arrows along the axis move the value by `step`, in the way that `grows`
 * gives. Shift+arrow, PageUp, and PageDown move it by `pageStep`: PageUp grows
 * the value, and PageDown shrinks it. Home and End set `min` and `max`. A key
 * with Ctrl, Meta, or Alt is for the browser, so it keeps its default. The
 * splitter calls `onValueChange` with the value clamped into its range, and
 * does not call it when the value stays. A handle gives the exact value and
 * bounds, so a key reaches each bound exactly. The splitter reports them to the
 * reader as whole numbers. A handle that takes another key, such
 * as Enter, gives `onKeyDown`. It runs first, and it cannot cancel the keys of
 * the splitter, because they are its activation.
 *
 * @remarks The WAI-ARIA window splitter pattern gives a focusable separator a
 * value, so a reader hears the size that the handle sets. The props require
 * the name, the orientation, the value, and the step, so no handle can drop
 * one. The keys are here, so the handles cannot drift apart in the keys they
 * take or in the way that the arrows go in a right-to-left layout.
 *
 * @internal
 */
export function Splitter({
	label,
	orientation,
	value,
	min,
	max,
	valueText,
	controls,
	step,
	pageStep = step,
	grows = 'end',
	onValueChange,
	onKeyDown,
	className,
	...props
}: SplitterProps) {
	const resizeByKey = (event: KeyboardEvent<HTMLHRElement>) => {
		if (hasBrowserModifier(event)) return

		const next = splitterKeyValue(event, {
			orientation,
			value,
			min,
			max,
			step,
			pageStep,
			grows,
		})

		if (next === null) return

		event.preventDefault()

		const clamped = clamp(next, min ?? -Infinity, max ?? Infinity)

		if (clamped !== value) onValueChange(clamped)
	}

	return (
		<hr
			{...props}
			onKeyDown={composeEventHandlers(onKeyDown, resizeByKey, alwaysResize)}
			className={cn(k().base, className)}
			tabIndex={0}
			aria-label={label}
			aria-orientation={orientation}
			aria-valuenow={Math.round(value)}
			aria-valuemin={min === undefined ? undefined : Math.round(min)}
			aria-valuemax={max === undefined ? Number.MAX_SAFE_INTEGER : Math.round(max)}
			aria-valuetext={valueText}
			aria-controls={controls}
		/>
	)
}
