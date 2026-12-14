'use client'

import { useMotionValue, useTransform } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { useIntl } from '../../primitives/intl/context'
import { MotionRoot } from '../../primitives/motion'
import * as m from '../../primitives/motion/motion-elements'
import type { ProgressGaugeVariants } from '../../recipes/kata/progress'
import { k } from '../../recipes/kata/progress'
import type { AccessibleName } from '../../types/accessible-name'
import { hasContent } from '../../utilities/children'
import { clamp } from '../../utilities/clamp'
import { pct } from '../../utilities/pct'
import {
	GAUGE_STEPS,
	GAUGE_STEP_GAP,
	GAUGE_STROKE_WIDTH,
	GAUGE_VIEW_BOX,
} from './progress-gauge-constants'
import type { ProgressStepsOptions } from './progress-steps'
import { resolveSteps, stepLevel, stepShare, stepTransition } from './progress-steps'
import { useProgressStepStart } from './use-progress-step-start'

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
		 * each two, or the count and the shape of the arcs. A rounded arc keeps
		 * the same gap between its round ends. The fill does not snap to an arc:
		 * with `max` equal to the count, each whole value fills whole arcs. The
		 * arcs fill one after another. The gauge rounds the count and holds it
		 * between 2 and 24. Omit it for a continuous ring.
		 */
		steps?: number | ProgressStepsOptions
	}

/**
 * Circular (radial) progress indicator rendered as a `role="progressbar"` over
 * an SVG ring whose arc shows the clamped percentage, with an optional center
 * readout. The ring mounts at its value and animates each change of value. The ring and the readout take the step of the nearest density
 * scope, and an explicit `size` opens a scope on the root. It respects
 * reduced-motion. With `steps`, the ring divides into equal arcs, with the
 * first gap at the top. Each arc fills in turn, at a constant pace.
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

	const percent = clamp(pct(value, 0, max), 0, 100)

	const steps = resolveSteps(rawSteps, GAUGE_STEPS.min, GAUGE_STEPS.max)

	const intl = useIntl()

	// The readout is a number that the reader sees, so it takes the digits of the locale.
	const label = centerLabel === true ? intl.formatNumber(Math.round(percent)) : centerLabel

	// The ring mounts at its value. A sweep up from zero on mount plays again
	// each time a tab panel brings the gauge back. The fill animates
	// `strokeDashoffset`, which is no transform, so the reduced-motion config
	// of motion does not skip it. Under reduced motion the ring moves to each
	// new value without a spring.
	const still = usePrefersReducedMotion()

	const ring = { strokeWidth, radius: (GAUGE_VIEW_BOX - strokeWidth) / 2, color, still }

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
				{steps === undefined ? (
					<ContinuousRing {...ring} percent={percent} />
				) : (
					<SteppedRing
						{...ring}
						level={stepLevel(clamp(value, 0, max), max, steps.count)}
						steps={steps.count}
						rounded={steps.rounded}
					/>
				)}
			</svg>

			{hasContent(label) && <span className={k().gauge.label}>{label}</span>}
		</div>
	)
}

/** The geometry and the motion that both forms of the ring share. */
type RingProps = { strokeWidth: number; radius: number; color: ProgressColor; still: boolean }

/** The ring with no steps: the track, and one arc of fill from the top. */
function ContinuousRing({
	strokeWidth,
	radius,
	color,
	still,
	percent,
}: RingProps & { percent: number }) {
	const circumference = 2 * Math.PI * radius

	const offset = circumference - (percent / 100) * circumference

	// The animation moves this value, which the fill reads through `style`.
	const dashOffset = useMotionValue(offset)

	// At 0% the dash has no length, but its round cap still paints a dot. The
	// fill fades out over the last cap width of its length, so 0% shows the
	// track only, and an arc longer than its caps shows at full opacity.
	const fillOpacity = useTransform(dashOffset, [circumference - strokeWidth, circumference], [1, 0])

	return (
		<>
			{/* Track */}
			<circle
				cx={GAUGE_VIEW_BOX / 2}
				cy={GAUGE_VIEW_BOX / 2}
				r={radius}
				fill="none"
				strokeWidth={strokeWidth}
				className={k().gauge.track}
			/>

			{/* Fill. The `m` circle animates with the features that a `MotionRoot` loads. */}
			<MotionRoot>
				<m.circle
					cx={GAUGE_VIEW_BOX / 2}
					cy={GAUGE_VIEW_BOX / 2}
					r={radius}
					fill="none"
					strokeWidth={strokeWidth}
					strokeLinecap="round"
					strokeDasharray={circumference}
					className={cn(k.color[color].stroke)}
					style={{ strokeDashoffset: dashOffset, opacity: fillOpacity }}
					initial={false}
					animate={{ strokeDashoffset: offset }}
					transition={still ? k.still : k.spring}
				/>
			</MotionRoot>
		</>
	)
}

/**
 * The ring with steps: one arc of track and one arc of fill for each step. The
 * first gap is at the top. Each arc of fill animates its own share, and the
 * arcs take turns (`stepTransition`).
 */
function SteppedRing({
	strokeWidth,
	radius,
	color,
	still,
	level,
	steps,
	rounded,
}: RingProps & { level: number; steps: number; rounded: boolean }) {
	const from = useProgressStepStart(level)

	const circumference = 2 * Math.PI * radius

	const pitch = circumference / steps

	// A round cap stands half the stroke past each end of the dash, so a
	// rounded dash is one stroke shorter, and the gap between the caps stays.
	const cap = rounded ? strokeWidth : 0

	const length = Math.max(pitch - GAUGE_STEP_GAP - cap, 0)

	const arc = (index: number) => ({
		cx: GAUGE_VIEW_BOX / 2,
		cy: GAUGE_VIEW_BOX / 2,
		r: radius,
		fill: 'none',
		strokeWidth,
		strokeLinecap: rounded ? ('round' as const) : ('butt' as const),
		strokeDasharray: `${length} ${circumference}`,
		// The dash starts at the start of the circle, which is the top. Each arc
		// turns to its place: past the steps before it, and half a gap and half a cap on.
		transform: `rotate(${((index * pitch + (GAUGE_STEP_GAP + cap) / 2) / circumference) * 360} ${GAUGE_VIEW_BOX / 2} ${GAUGE_VIEW_BOX / 2})`,
	})

	const indexes = Array.from({ length: steps }, (_, index) => index)

	return (
		<>
			{indexes.map((index) => (
				<circle key={index} {...arc(index)} className={k().gauge.track} />
			))}

			{/* Fill. The `m` circles animate with the features that a `MotionRoot` loads. */}
			<MotionRoot>
				{indexes.map((index) => {
					const share = stepShare(index, level)

					const transition = stepTransition(index, from, level, still)

					return (
						<m.circle
							key={index}
							{...arc(index)}
							className={cn(k.color[color].stroke)}
							initial={false}
							animate={{
								strokeDashoffset: length * (1 - share),
								// An empty rounded dash still paints the dot of its caps, so an
								// empty arc hides. It shows as the fill reaches it, and hides as
								// the fill leaves it.
								opacity: share > 0 ? 1 : 0,
							}}
							transition={{
								strokeDashoffset: transition,
								opacity: {
									duration: 0,
									delay: share > 0 ? transition.delay : transition.delay + transition.duration,
								},
							}}
						/>
					)
				})}
			</MotionRoot>
		</>
	)
}
