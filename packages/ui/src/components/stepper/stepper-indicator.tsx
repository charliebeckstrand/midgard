'use client'

import { Check } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { Glyph } from '../../primitives/glyph/glyph'
import { Mark } from '../../primitives/mark'
import { useMarkLabel } from '../../primitives/mark/context'
import { hasContent } from '../../utilities/children'
import { useStepper, useStepperStep } from './context'

/** Props for {@link StepperIndicator}: `className` plus `<span>` attributes. */
export type StepperIndicatorProps = ComponentProps<'span'>

/**
 * The leading marker of a {@link StepperStep} (number, checkmark, or dot)
 * styled by the step's state. Renders a `<Mark>` that travels between steps on
 * the current step, and a hover and a focus mark when the stepper is navigable.
 *
 * @remarks
 * A completed step fills green and draws a checkmark. `<StepperStep>` injects a
 * default instance when the consumer omits one, and names the state for
 * assistive tech after the title. Pass a number or another glyph as `children`
 * to replace the checkmark. On the current step, it paints in white above the
 * blue fill. On an invalid step, a "!" takes the place of the content.
 */
export function StepperIndicator({ className, children, ...props }: StepperIndicatorProps) {
	const { slots } = useStepper()
	const { state, invalid } = useStepperStep()

	// The "!" of an invalid step takes the place of the content, so the two do not paint over each other.
	let content: ReactNode =
		children ?? (state === 'completed' && <Glyph icon={Check} className={slots.indicator.check} />)

	if (invalid) content = null

	// The fill is a wash, so the content takes its ink on the fill from
	// `data-marked`, and splits while the fill travels across it.
	const markLabel = useMarkLabel(state === 'current')

	return (
		<span data-slot="stepper-indicator" className={cn(slots.indicator.base, className)} {...props}>
			{state === 'current' && <Mark className={slots.indicator.fill} />}
			{hasContent(content) && (
				<span {...markLabel} className={slots.indicator.glyph}>
					{content}
				</span>
			)}
			{invalid && (
				<span
					aria-hidden="true"
					data-slot="stepper-invalid-mark"
					className={slots.indicator.invalidMark}
				>
					!
				</span>
			)}
		</span>
	)
}
