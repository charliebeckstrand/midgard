import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/chart'
import { rangeKeys } from '../../../../utilities/range-keys'
import type { Vec } from '../chart-orientation'
import { cssLength, type FittedPart } from './engine'

/** The alignment of a label on its point: the `text-anchor` and the `dominant-baseline`. @internal */
export type TextAlign = {
	anchor: 'start' | 'middle' | 'end'
	baseline: 'central' | 'hanging' | 'auto' | 'middle'
}

/**
 * An axis label or an axis title of the prepaint. The text keeps its size in
 * px, so the fit places only its point.
 *
 * @internal
 */
export type TextPart = {
	kind: 'text'
	role: 'tick' | 'title'
	text: string
	/** The lines of a wrapped label, or `null` for one line. */
	lines: readonly string[] | null
	align: TextAlign
	/** The tilt in degrees, or 0 for none. */
	rotate: number
	/** The gap in px between two lines of a wrapped label. */
	leading: number
	at: { x: number; y: number }
}

/** A label at a point. @internal */
export function textPart({ x, y }: Vec, label: Omit<TextPart, 'kind' | 'at'>): TextPart {
	return { kind: 'text', ...label, at: { x, y } }
}

/** The view of a label, placed by a transform. @internal */
export function TextView({ part }: { part: FittedPart<TextPart> }) {
	const rotate = part.rotate ? ` rotate(${part.rotate}deg)` : ''

	return (
		<text
			textAnchor={part.align.anchor}
			dominantBaseline={part.align.baseline}
			style={{
				transform: `translate(${cssLength(part.at.x)}, ${cssLength(part.at.y)})${rotate}`,
			}}
			className={cn(part.role === 'title' ? k.axis.title : k.tick)}
		>
			{part.lines
				? rangeKeys(part.lines.length, 'line').map((key, index) => (
						<tspan key={key} x={0} dy={index === 0 ? 0 : part.leading}>
							{part.lines?.[index]}
						</tspan>
					))
				: part.text}
		</text>
	)
}
