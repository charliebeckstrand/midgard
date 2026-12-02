import { type ChartPaint, rawColor, strokeClass } from '../chart-color/paint'
import { REFERENCE_DASH, REFERENCE_STROKE_WIDTH } from '../chart-constants'
import type { Vec } from '../chart-orientation'
import { between, type DrawingLength, type FittedPart } from './engine'
import { PlacedBox } from './placed-box'

/**
 * One piece of a reference rule in the prepaint: the rule between two of its
 * breaks. A dashed piece starts on a full dash, as the measured rule draws
 * each piece.
 *
 * @internal
 */
export type ReferencePart = {
	kind: 'reference'
	/** The axis that the rule runs along. */
	along: 'x' | 'y'
	paint: ChartPaint
	dashed: boolean
	at: { x1: number; y1: number; x2: number; y2: number }
}

/** The half of the width of a rule, in px. @internal */
const HALF = REFERENCE_STROKE_WIDTH / 2

/** The box of a rule across the rule: its stroke. @internal */
const ACROSS: DrawingLength = { px: REFERENCE_STROKE_WIDTH, width: 0, height: 0 }

/** A piece of a rule from one point to another, along one axis. @internal */
export function referencePart(
	{ from, to }: { from: Vec; to: Vec },
	{ paint, dashed }: Pick<ReferencePart, 'paint' | 'dashed'>,
): ReferencePart {
	return {
		kind: 'reference',
		along: from.y === to.y ? 'x' : 'y',
		paint,
		dashed,
		at: { x1: from.x, y1: from.y, x2: to.x, y2: to.y },
	}
}

/**
 * The view of a piece of a rule. An SVG `line` takes no CSS position, so the
 * piece draws in an SVG of its own on its span. The box is centered on the
 * rule.
 *
 * @internal
 */
export function ReferenceView({ part }: { part: FittedPart<ReferencePart> }) {
	const { x1, y1, x2, y2 } = part.at

	const flat = part.along === 'x'

	const box = flat
		? { x: x1, y: { ...y1, px: y1.px - HALF }, width: between(x1, x2), height: ACROSS }
		: { x: { ...x1, px: x1.px - HALF }, y: y1, width: ACROSS, height: between(y1, y2) }

	const color = rawColor(part.paint)

	return (
		<PlacedBox box={box}>
			<line
				data-slot="chart-reference-line"
				x1={flat ? 0 : HALF}
				y1={flat ? HALF : 0}
				x2={flat ? '100%' : HALF}
				y2={flat ? HALF : '100%'}
				strokeWidth={REFERENCE_STROKE_WIDTH}
				strokeDasharray={part.dashed ? REFERENCE_DASH : undefined}
				className={strokeClass(part.paint)}
				style={color ? { stroke: color } : undefined}
			/>
		</PlacedBox>
	)
}
