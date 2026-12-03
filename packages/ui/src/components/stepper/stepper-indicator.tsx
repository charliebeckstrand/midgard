'use client'

import { Check } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { ActiveIndicator } from '../../primitives/active-indicator/active-indicator'
import { Glyph } from '../../primitives/glyph/glyph'
import { hasContent } from '../../utilities/children'
import { useStepper, useStepperStep } from './context'

/** Props for {@link StepperIndicator}: `className` plus `<span>` attributes. */
export type StepperIndicatorProps = ComponentProps<'span'>

/**
 * The leading marker of a {@link StepperStep} (number, checkmark, or dot)
 * styled by the step's state. Renders an animated `<ActiveIndicator>` overlay on
 * the current step, and a hover and a focus mark when the stepper is navigable.
 *
 * @remarks
 * A completed step fills green and draws a checkmark. `<StepperStep>` injects a
 * default instance when the consumer omits one, and names the state for
 * assistive tech after the title. Pass a number or another glyph as `children`
 * to replace the checkmark. On the current step, it paints in white above the
 * blue fill.
 */
export function StepperIndicator({ className, children, ...props }: StepperIndicatorProps) {
	const { slots } = useStepper()
	const { state, invalid } = useStepperStep()

	const content =
		children ??
		(state === 'completed' && !invalid && <Glyph icon={Check} className={slots.indicator.check} />)

	return (
		<span data-slot="stepper-indicator" className={cn(slots.indicator.base, className)} {...props}>
			{state === 'current' && (
				<ActiveIndicator className={slots.indicator.fill} style={{ borderRadius: '9999px' }} />
			)}
			{hasContent(content) && <span className={slots.indicator.glyph}>{content}</span>}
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
