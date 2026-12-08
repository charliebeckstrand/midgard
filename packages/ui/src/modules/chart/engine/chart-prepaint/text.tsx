import { cn } from '../../../../core/cn'
import type { Vec } from '../../../../plot/coords'
import { k } from '../../../../recipes/kata/chart'
import type { FittedPart } from './engine'
import { cssLength } from './engine'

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
	align: TextAlign
	/** The tilt in degrees, or 0 for none. */
	rotate: number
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
			{part.text}
		</text>
	)
}
