import { cn } from '../../../../core/cn'
import type { Vec } from '../../../../plot/coords'
import { k } from '../../../../recipes/kata/chart'
import type { DrawingLength, FittedPart } from './engine'
import { between } from './engine'
import { PlacedBox } from './placed-box'

/**
 * A hairline of the prepaint: a gridline, a category divider, or the axis
 * line, from one point to another along one axis.
 *
 * @internal
 */
export type RulePart = {
	kind: 'rule'
	role: 'grid' | 'divider' | 'axis'
	/** The axis that the rule runs along. */
	along: 'x' | 'y'
	at: { x1: number; y1: number; x2: number; y2: number }
	/** Whether the rule draws dashed, as a divider can. @defaultValue false */
	dashed?: boolean
}

/** The half of the width of a rule, in px. @internal */
const HALF = 0.5

/**
 * The box of a rule across the rule: 1 px. Chromium paints nothing in an SVG
 * of no size, also with visible overflow.
 *
 * @internal
 */
const ACROSS: DrawingLength = { px: 1, width: 0, height: 0 }

/** A rule from one point to another, along one axis. @internal */
export function rulePart(
	role: RulePart['role'],
	along: RulePart['along'],
	{ from, to }: { from: Vec; to: Vec },
): RulePart {
	return { kind: 'rule', role, along, at: { x1: from.x, y1: from.y, x2: to.x, y2: to.y } }
}

/**
 * The view of a rule. An SVG `line` takes no CSS position, so the rule draws
 * in an SVG of its own on its span, as the measured line draws on that span.
 * The box is centered on the rule.
 *
 * @internal
 */
export function RuleView({ part }: { part: FittedPart<RulePart> }) {
	const { x1, y1, x2, y2 } = part.at

	const flat = part.along === 'x'

	const box = flat
		? { x: x1, y: { ...y1, px: y1.px - HALF }, width: between(x1, x2), height: ACROSS }
		: { x: { ...x1, px: x1.px - HALF }, y: y1, width: ACROSS, height: between(y1, y2) }

	return (
		<PlacedBox box={box}>
			<line
				x1={flat ? 0 : HALF}
				y1={flat ? HALF : 0}
				x2={flat ? '100%' : HALF}
				y2={flat ? HALF : '100%'}
				strokeWidth={1}
				strokeDasharray={part.dashed ? '3 3' : undefined}
				shapeRendering="crispEdges"
				className={cn(part.role === 'axis' ? k.axis.line : k.grid)}
			/>
		</PlacedBox>
	)
}
