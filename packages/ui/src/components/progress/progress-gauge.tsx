'use client'

import { useMotionValue, useTransform } from 'motion/react'
import { type ComponentProps, type ReactNode, useId } from 'react'
import { cn } from '../../core/cn'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { useIntl } from '../../primitives/intl/use-intl'
import { ReducedMotion } from '../../primitives/reduced-motion'
import * as m from '../../primitives/reduced-motion/reduced-motion-elements'
import { k, type ProgressGaugeVariants } from '../../recipes/kata/progress'
import type { AccessibleName } from '../../types/accessible-name'
import { hasContent } from '../../utilities/children'
import { clamp } from '../../utilities/clamp'
import { pct } from '../../utilities/pct'
import {
	GAUGE_STEP_GAP,
	GAUGE_STEPS,
	GAUGE_STROKE_WIDTH,
	GAUGE_VIEW_BOX,
} from './progress-gauge-constants'

type ProgressColor = keyof typeof k.color

/**
 * Props for {@link ProgressGauge}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`), enforced at the type level by `AccessibleName`. The root
 * `<div>` takes the rest. The gauge gives `color` a meaning of its own, and
 * draws its own ring in place of `children`.
 */
export type ProgressGaugeProps = AccessibleName &
	ProgressGaugeVariants &
	Omit<ComponentProps<'div'>, 'color' | 'children' | 'aria-label' | 'aria-labelledby'> & {
		/**
		 * The current progress. The gauge holds it between 0 and `max`, and reads `NaN` as 0.
		 *
		 * @defaultValue 0
		 */
		value?: number
		/**
		 * The value of a full ring.
		 *
		 * @defaultValue 100
		 */
		max?: number
		/**
		 * The palette color of the arc.
		 *
		 * @defaultValue 'zinc'
		 */
		color?: ProgressColor
		/**
		 * Center readout; pass `true` to render the rounded percentage in the
		 * digits of the locale, or a node for custom content.
		 */
		centerLabel?: ReactNode | boolean
		/**
		 * Ring thickness in viewBox units, held between 1 and 6. A thinner ring
		 * breaks up at the smallest step. A thicker ring crowds the center readout.
		 * @minimum 1
		 * @maximum 6
		 * @defaultValue 3.5
		 */
		strokeWidth?: number
		/**
		 * The count of equal arcs that the ring divides into, with a gap between
		 * each two. The fill does not snap to an arc: with `max` equal to `steps`,
		 * each whole value fills whole arcs. The gauge rounds the count and holds
		 * it between 2 and 24. Omit it for a continuous ring.
		 * @minimum 2
		 * @maximum 24
		 */
		steps?: number
	}

/**
 * Circular (radial) progress indicator rendered as a `role="progressbar"` over
 * an SVG ring whose arc shows the clamped percentage, with an optional center
 * readout. The ring mounts at its value and animates each change of value. The ring and the readout take the step of the nearest density
 * scope, and an explicit `size` opens a scope on the root. It respects
 * reduced-motion. With `steps`, the ring divides into equal arcs, with the
 * first gap at the top.
 *
 * @remarks
 * Always determinate: exposes `aria-valuenow`/`aria-valuemin`/`aria-valuemax`,
 * with `value` clamped to `[0, max]`. A `NaN` value reads as `0`. The decorative SVG is `aria-hidden`. The
 * accessible name is required by {@link ProgressGaugeProps}.
 */
export function ProgressGauge({
	value: rawValue = 0,
	max = 100,
	size,
	color = 'zinc',
	centerLabel,
	strokeWidth: rawStrokeWidth = 3.5,
	steps: rawSteps,
	className,
	...props
}: ProgressGaugeProps) {
	// The gauge is always determinate, so a NaN value reads as zero. Otherwise NaN
	// reaches the ring offset, the readout, and `aria-valuenow`.
	const value = Number.isNaN(rawValue) ? 0 : rawValue

	const strokeWidth = clamp(rawStrokeWidth, GAUGE_STROKE_WIDTH.min, GAUGE_STROKE_WIDTH.max)

	const radius = (GAUGE_VIEW_BOX - strokeWidth) / 2

	const percent = clamp(pct(value, 0, max), 0, 100)

	const circumference = 2 * Math.PI * radius

	const offset = circumference - (percent / 100) * circumference

	const steps =
		rawSteps === undefined || Number.isNaN(rawSteps)
			? undefined
			: clamp(Math.round(rawSteps), GAUGE_STEPS.min, GAUGE_STEPS.max)

	// A mask id is a fragment in `url()`, which does not take the colons of `useId`.
	const maskId = `progress-gauge-steps-${useId().replace(/[^\w-]/g, '')}`

	const intl = useIntl()

	// The readout is a number that the reader sees, so it takes the digits of the locale.
	const label = centerLabel === true ? intl.formatNumber(Math.round(percent)) : centerLabel

	// The ring mounts at its value. A sweep up from zero on mount plays again
	// each time a tab panel brings the gauge back. The fill animates
	// `strokeDashoffset`, which is no transform, so the reduced-motion config
	// of motion does not skip it. Under reduced motion the ring moves to each
	// new value without a spring.
	const still = usePrefersReducedMotion()

	// The animation moves this value, which the fill reads through `style`.
	const dashOffset = useMotionValue(offset)

	// At 0% the dash has no length, but its round cap still paints a dot. The
	// fill fades out over the last cap width of its length, so 0% shows the
	// track only, and an arc longer than its caps shows at full opacity. A ring
	// with steps has butt caps, which paint no dot, so its fill does not fade.
	const fillOpacity = useTransform(dashOffset, [circumference - strokeWidth, circumference], [1, 0])

	return (
		<div
			data-slot="progress-gauge"
			data-density={size}
			{...props}
			role="progressbar"
			aria-valuenow={clamp(value, 0, max)}
			aria-valuemin={0}
			aria-valuemax={max}
			className={cn(k().gauge.base, className)}
		>
			<svg
				aria-hidden="true"
				viewBox={`0 0 ${GAUGE_VIEW_BOX} ${GAUGE_VIEW_BOX}`}
				className="size-full -rotate-90"
			>
				{steps !== undefined && (
					<mask
						id={maskId}
						maskUnits="userSpaceOnUse"
						x={0}
						y={0}
						width={GAUGE_VIEW_BOX}
						height={GAUGE_VIEW_BOX}
					>
						{/*
						 * The dashes are the arcs. Each dash is wider than the ring, so the
						 * mask cuts only the gaps. The ring starts at the top, and the
						 * offset puts the middle of a gap there.
						 */}
						<circle
							cx={GAUGE_VIEW_BOX / 2}
							cy={GAUGE_VIEW_BOX / 2}
							r={radius}
							fill="none"
							stroke="white"
							strokeWidth={strokeWidth + 2}
							strokeDasharray={`${circumference / steps - GAUGE_STEP_GAP} ${GAUGE_STEP_GAP}`}
							strokeDashoffset={-GAUGE_STEP_GAP / 2}
						/>
					</mask>
				)}

				<g mask={steps === undefined ? undefined : `url(#${maskId})`}>
					{/* Track */}
					<circle
						cx={GAUGE_VIEW_BOX / 2}
						cy={GAUGE_VIEW_BOX / 2}
						r={radius}
						fill="none"
						strokeWidth={strokeWidth}
						className={k().gauge.track}
					/>

					{/* Fill. The `m` circle animates with the features that a `ReducedMotion` root loads. */}
					<ReducedMotion>
						<m.circle
							cx={GAUGE_VIEW_BOX / 2}
							cy={GAUGE_VIEW_BOX / 2}
							r={radius}
							fill="none"
							strokeWidth={strokeWidth}
							strokeLinecap={steps === undefined ? 'round' : 'butt'}
							strokeDasharray={circumference}
							className={cn(k.color[color].stroke)}
							style={{
								strokeDashoffset: dashOffset,
								opacity: steps === undefined ? fillOpacity : 1,
							}}
							initial={false}
							animate={{ strokeDashoffset: offset }}
							transition={still ? k.still : k.spring}
						/>
					</ReducedMotion>
				</g>
			</svg>

			{hasContent(label) && <span className={k().gauge.label}>{label}</span>}
		</div>
	)
}
