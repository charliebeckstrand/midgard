import { useState } from 'react'
import { useHydrated } from '../../../hooks/use-hydrated'
import type { PrepaintStep } from '../engine/chart-prepaint/engine'
import { cappedSteps } from '../engine/chart-prepaint/prepaint'
import type { FrameAt } from '../engine/use-chart-frame-sizing'
import type { PieLayoutInput } from './sector-chart-callouts'
import type { CalloutPiePart } from './sector-chart-prepaint'
import { calloutPieSource } from './sector-chart-prepaint'

/**
 * The steps of the prepaint of a callout pie ({@link calloutPieSource}). The
 * step search reads the layout at many widths, so it runs once for the mount,
 * as in `HeldPrepaint`. A chart with no callouts, a chart that mounts after
 * hydration, and a box that does not follow its width ({@link FrameAt}) take no
 * step.
 *
 * @internal
 */
export function useCalloutSteps(
	input: PieLayoutInput,
	frameAt: FrameAt | null,
): PrepaintStep<CalloutPiePart>[] {
	const hydrated = useHydrated()

	const [steps] = useState(() =>
		input.show && !hydrated && frameAt ? cappedSteps(calloutPieSource(input, frameAt)) : [],
	)

	return steps
}
