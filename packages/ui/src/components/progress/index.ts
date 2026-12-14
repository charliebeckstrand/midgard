/**
 * Progress indicators: a linear bar and a circular gauge.
 *
 * @packageDocumentation
 */

export type { ProgressGaugeVariants, ProgressTrackVariants } from '../../recipes/kata/progress'
export {
	ProgressBar,
	type ProgressBarProps,
	type ProgressColor,
	type ProgressMark,
	type ProgressSegment,
} from './progress-bar'
export { ProgressBarSkeleton, type ProgressBarSkeletonProps } from './progress-bar-skeleton'
export { ProgressGauge, type ProgressGaugeProps } from './progress-gauge'
export { ProgressGaugeSkeleton, type ProgressGaugeSkeletonProps } from './progress-gauge-skeleton'
export type { ProgressStepsOptions } from './progress-steps'
