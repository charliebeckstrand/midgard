'use client'

import type { MotionStyle } from 'motion/react'
import { controlRadius } from '../../core/density/geometry'
import type { DensityStep } from '../../core/density/steps'
import { useHydrated } from '../../hooks/use-hydrated'
import { k } from '../../recipes/kata/active-indicator'
import { useDensityStep } from '../density/use-density-step'

/** The props of {@link useActiveIndicatorRadius}: a class and a style for `ActiveIndicator`. */
type IndicatorRadius = { className: string; style: MotionStyle }

/**
 * Gives an active indicator the radius of the control or the button under it
 * at each step (`dan.radius.control`).
 *
 * The class of the ramp sets the radius at the first paint. Motion corrects
 * only an inline radius in px during a morph, so after hydration the style
 * also gives the px value of the step. The step on the server and in the
 * hydration render is `md` (`useDensityStep`), so the style has no radius
 * until hydration, and the class applies.
 *
 * @param explicit - The `size` prop of the item, if it has one.
 * @returns The class and the style of the indicator.
 * @internal
 */
export function useActiveIndicatorRadius(explicit?: DensityStep): IndicatorRadius {
	const step = useDensityStep(explicit)

	const hydrated = useHydrated()

	return {
		className: k.control,
		style: { borderRadius: hydrated ? controlRadius(step) : undefined },
	}
}
