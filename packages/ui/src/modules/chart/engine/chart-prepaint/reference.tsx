import type { PlotPaint } from '../../../../plot/color/paint'
import { rawColor, strokeClass } from '../../../../plot/color/paint'
import type { Vec } from '../../../../plot/coords'
import {
	REFERENCE_DASH,
	REFERENCE_DASH_OFF,
	REFERENCE_DASH_PERIOD,
	REFERENCE_STROKE_WIDTH,
} from '../chart-constants'
import type { DrawingLength, FittedPart } from './engine'
import { between, cssLength } from './engine'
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
	paint: PlotPaint
	dashed: boolean
	at: { x1: number; y1: number; x2: number; y2: number }
}

/** The half of the width of a rule, in px. @internal */
const HALF = REFERENCE_STROKE_WIDTH / 2

/** The box of a rule across the rule: its stroke. @internal */
const ACROSS: DrawingLength = { px: REFERENCE_STROKE_WIDTH, width: 0, height: 0 }

/**
 * The clip of a dashed piece of `span`, which cuts the rest of the piece past
 * its last full dash, as the measured rule leaves it empty. The dashes repeat
 * from the start of the piece, so the clip keeps the full periods that fit.
 * The clip spans the stroke across the rule, past the box.
 *
 * @internal
 */
function dashClip(span: DrawingLength, flat: boolean): string {
	const length = cssLength(span)

	const drawn = `max(0px, round(down, ${length} + ${REFERENCE_DASH_OFF}px, ${REFERENCE_DASH_PERIOD}px) - ${REFERENCE_DASH_OFF}px)`

	const rest = `calc(${length} - ${drawn})`

	return flat ? `inset(-${HALF}px ${rest} -${HALF}px 0)` : `inset(0 -${HALF}px ${rest} -${HALF}px)`
}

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
 * rule. A dashed piece clips the rest past its last full dash.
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
		<PlacedBox
			box={box}
			clip={part.dashed ? dashClip(flat ? box.width : box.height, flat) : undefined}
		>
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
