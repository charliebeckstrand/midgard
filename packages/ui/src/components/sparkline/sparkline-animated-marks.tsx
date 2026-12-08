'use client'

import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { useStrokeDraw } from '../../hooks/use-stroke-draw'
import { MotionRoot } from '../../primitives/motion'
import * as m from '../../primitives/motion/motion-elements'
import { k } from '../../recipes/kata/sparkline'
import type { SparklineMarksProps } from './sparkline'
import { AREA_FILL_OPACITY } from './sparkline-constants'

/**
 * The Framer Motion marks: the same shapes as the static marks, revealed on
 * mount. {@link Sparkline} renders them only under `animate`. They open their
 * own {@link MotionRoot}, so the static sparkline carries no motion runtime.
 * The grow (`height`), the draw (`pathLength`), and the pop (`r`) are no
 * transform, so the reduced-motion config of that root does not skip them. The
 * area fade is opacity, which that root plays. Under reduced motion the bars,
 * the line, the area, and the end point therefore mount at rest, as they do on
 * the server.
 * @internal
 */
export function AnimatedSparklineMarks({
	shape,
	geometry,
	strokeWidth,
	fill,
	endPoint,
	barRadius,
	pointRadius,
	strokeClass,
	fillClass,
}: SparklineMarksProps) {
	const still = usePrefersReducedMotion()

	// The line paints nothing at zero length, so it shows no dot at its far end before the draw.
	const draw = useStrokeDraw(still)

	if (shape === 'bar') {
		// `bar.index` paces the stagger too, so a bar rises on its own slot's beat.
		// The run ends at the slot of the last bar.
		const slots = (geometry.bars.at(-1)?.index ?? 0) + 1

		return (
			<MotionRoot>
				{geometry.bars.map((bar) => (
					<m.rect
						key={bar.index}
						x={bar.x}
						width={bar.width}
						rx={barRadius}
						className={fillClass}
						initial={still ? false : { y: geometry.baseline, height: 0 }}
						animate={{ y: bar.y, height: bar.height }}
						transition={{ ...k.motion.grow, delay: k.motion.stagger.delay(bar.index, slots) }}
					/>
				))}
			</MotionRoot>
		)
	}

	if (!geometry.line) return null

	return (
		<MotionRoot>
			{fill && (
				<m.path
					d={geometry.area}
					stroke="none"
					fillOpacity={AREA_FILL_OPACITY}
					className={fillClass}
					initial={still ? false : { opacity: 0 }}
					animate={{ opacity: 1 }}
					transition={k.motion.fade}
				/>
			)}

			<m.path
				d={geometry.line}
				fill="none"
				strokeWidth={strokeWidth}
				strokeLinecap="round"
				strokeLinejoin="round"
				className={strokeClass}
				style={draw}
				animate={{ pathLength: 1 }}
				transition={k.motion.draw}
			/>

			{endPoint && geometry.last && (
				<m.circle
					cx={geometry.last.x}
					cy={geometry.last.y}
					className={fillClass}
					initial={still ? false : { r: 0, opacity: 0 }}
					animate={{ r: pointRadius, opacity: 1 }}
					transition={k.motion.land}
				/>
			)}
		</MotionRoot>
	)
}
