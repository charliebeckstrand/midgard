'use client'

import { type ReactNode, useId, useState } from 'react'
import { cn } from '../../../../core/cn'
import { rangeKeys } from '../../../../utilities/range-keys'
import type { ChartTexture } from '../use-chart-texture'
import { type BarPart, BarView } from './bar'
import { type CalloutPart, CalloutView } from './callout'
import { type CellPart, CellView } from './cell'
import { type DiscPart, DiscView } from './disc'
import { type FittedPart, type PrepaintSource, type PrepaintStep, prepaintSteps } from './engine'
import { type LabelPart, LabelView } from './label'
import { type LinesPart, LinesView } from './lines'
import { type PointPart, PointView } from './point'
import { type ReferencePart, ReferenceView } from './reference'
import { type RulePart, RuleView } from './rule'
import { type TextPart, TextView } from './text'

/** One part of a prepaint scene, of each kind that {@link ChartPrepaint} draws. @internal */
export type ScenePart =
	| RulePart
	| TextPart
	| BarPart
	| LinesPart
	| PointPart
	| ReferencePart
	| LabelPart
	| CalloutPart
	| DiscPart
	| CellPart

/** One fitted part of a prepaint scene. @internal */
type FittedScenePart = FittedPart<ScenePart>

/** The fitted part of one kind. @internal */
type FittedKind<Kind extends ScenePart['kind']> = Extract<FittedScenePart, { kind: Kind }>

/**
 * The view of each kind of part, and whether the view places an SVG of its own
 * on its box. A run of the other parts shares one full-box SVG.
 *
 * @internal
 */
const PART_VIEWS: {
	[Kind in ScenePart['kind']]: {
		view: (props: { part: FittedKind<Kind>; texture: ChartTexture }) => ReactNode
		placed: boolean
	}
} = {
	rule: { view: RuleView, placed: true },
	text: { view: TextView, placed: false },
	bar: { view: BarView, placed: false },
	lines: { view: LinesView, placed: true },
	point: { view: PointView, placed: false },
	reference: { view: ReferenceView, placed: true },
	label: { view: LabelView, placed: false },
	callout: { view: CalloutView, placed: true },
	disc: { view: DiscView, placed: false },
	cell: { view: CellView, placed: false },
}

/**
 * The most steps that a prepaint draws. Each step draws the whole chart, so a
 * chart whose labels change at many widths draws no prepaint, and its box stays
 * empty until it has a width.
 *
 * @internal
 */
const MAX_PREPAINT_STEPS = 12

/**
 * The steps of the first source that a prepaint can draw: one step or more,
 * and at most {@link MAX_PREPAINT_STEPS}. A source whose decisions change at
 * too many widths gives way to the next, which draws less. With no such
 * source, it gives no step.
 *
 * @param sources - The sources, from the one that draws the most.
 * @internal
 */
export function drawableSteps(
	sources: readonly PrepaintSource<ScenePart>[],
): PrepaintStep<ScenePart>[] {
	for (const source of sources) {
		const steps = prepaintSteps(source, MAX_PREPAINT_STEPS)

		if (steps.length > 0 && steps.length <= MAX_PREPAINT_STEPS) return steps
	}

	return []
}

/** The name of the query container of the prepaint: the drawing box. @internal */
const CONTAINER = 'chart-prepaint'

/**
 * The drawing box of the prepaint: the box of the measured SVG. The measure
 * rounds the plot box to whole px, and the SVG takes that size at the top left
 * of the box. A plot box can take a part of a pixel, such as in a dashboard
 * tile, whose rows are a share of the width of the board. The prepaint thus
 * rounds its box in the same way, so each container unit reads the size that
 * the measure reads, and no label moves when the measured SVG takes its place.
 * A browser with no `round()` takes the box as it is.
 *
 * @remarks
 * An `aspect` box that has no legend in its ratio, such as the box of a
 * heatmap, is the exception. The measure gives it the height of the rounded
 * width, and the prepaint rounds the height of the box. At a width of part
 * pixels, the two heights can be one px apart.
 *
 * @internal
 */
const DRAWING_BOX = cn(
	// biome-ignore lint/plugin/no-physical-side: the drawing keeps its physical axis, as the measured SVG does
	'absolute left-0 top-0 size-full',
	'supports-[width:round(1px,1px)]:w-[round(100%,1px)] supports-[width:round(1px,1px)]:h-[round(100%,1px)]',
)

/** Props for {@link ChartPrepaint}. @internal */
type ChartPrepaintProps = {
	steps: PrepaintStep<ScenePart>[]
	/** The texture of the chart, which gives the tile of each bar and wash. */
	texture: ChartTexture
}

/**
 * The style that shows one step of each prepaint: a step shows from its first
 * width to the first width of the next step. The measured width is rounded to
 * whole px, so each query starts half a pixel early. The query and the measure
 * then take the same step, also in a browser that does not round the box
 * ({@link DRAWING_BOX}). A rule selects only the steps of its own
 * prepaint, so two charts do not share a rule.
 *
 * @internal
 */
function stepRules(id: string, steps: readonly { from: number }[]): string {
	return steps
		.map((step, index) => {
			const next = steps[index + 1]

			const range = [
				index > 0 && `(width >= ${step.from - 0.5}px)`,
				next && `(width < ${next.from - 0.5}px)`,
			].filter(Boolean)

			const selector = `[data-prepaint="${id}"][data-prepaint-step="${index}"]`

			return range.length > 0
				? `@container ${CONTAINER} ${range.join(' and ')}{${selector}{display:block}}`
				: `${selector}{display:block}`
		})
		.join('')
}

/** The run of parts that one full-box SVG draws, or a part that places its own SVG. @internal */
type Layer = { placed: false; parts: FittedScenePart[] } | { placed: true; part: FittedScenePart }

/** Splits a scene into its layers, in order ({@link PART_VIEWS}). @internal */
function sceneLayers(scene: readonly FittedScenePart[]): Layer[] {
	const layers: Layer[] = []

	for (const part of scene) {
		if (PART_VIEWS[part.kind].placed) {
			layers.push({ placed: true, part })

			continue
		}

		const last = layers.at(-1)

		if (last && !last.placed) last.parts.push(part)
		else layers.push({ placed: false, parts: [part] })
	}

	return layers
}

/** The view of a part, by its kind ({@link PART_VIEWS}). @internal */
function PartView<Kind extends ScenePart['kind']>({
	part,
	texture,
}: {
	part: FittedKind<Kind>
	texture: ChartTexture
}) {
	const View = PART_VIEWS[part.kind].view

	return <View part={part} texture={texture} />
}

/** The drawing of one step: its layers, in the order of the measured drawing. @internal */
function PrepaintScene({
	scene,
	texture,
}: {
	scene: readonly FittedScenePart[]
	texture: ChartTexture
}) {
	const layers = sceneLayers(scene)

	return rangeKeys(layers.length, 'layer').map((key, index) => {
		const layer = layers[index]

		if (!layer) return null

		if (layer.placed) return <PartView key={key} part={layer.part} texture={texture} />

		return (
			<svg
				key={key}
				aria-hidden="true"
				// The drawing is physical, as the measured drawing is.
				direction="ltr"
				className="absolute inset-0 size-full overflow-visible"
			>
				{rangeKeys(layer.parts.length, 'part').map((partKey, at) => {
					const part = layer.parts[at]

					return part && <PartView key={partKey} part={part} texture={texture} />
				})}
			</svg>
		)
	})
}

/**
 * The drawing of a chart before its box is measured: the server render and
 * the hydration render. Each step of the prepaint ({@link prepaintSteps})
 * draws its fitted scene, and a container query on the drawing box shows the
 * step of its width. Each coordinate is px plus container units, so the
 * drawing sits where the measured drawing draws it, at each size in the step.
 *
 * The prepaint draws the chrome, the marks, and the text of the plot at rest.
 * Once the box is
 * measured, the frame draws its measured SVG in place of the prepaint. A chart
 * with no step, or with more steps than {@link MAX_PREPAINT_STEPS}, draws no
 * prepaint, and its box stays empty until it has a width.
 *
 * @internal
 */
export function ChartPrepaint({ steps, texture }: ChartPrepaintProps) {
	const id = useId()

	if (steps.length === 0 || steps.length > MAX_PREPAINT_STEPS) return null

	return (
		<div
			data-slot="chart-prepaint"
			aria-hidden="true"
			className={DRAWING_BOX}
			style={{ containerType: 'size', containerName: CONTAINER }}
		>
			<style>{stepRules(id, steps)}</style>

			{/* The texture tiles, once, outside each step: a tile under `display: none`
			    paints nothing in some engines. */}
			{texture.defs && (
				<svg aria-hidden="true" className="absolute size-0">
					{texture.defs}
				</svg>
			)}

			{/* A step with no scene draws nothing, and its range keeps the steps
			    beside it out. */}
			{steps.map(
				(step, index) =>
					step.scene && (
						<div
							key={step.from}
							data-prepaint={id}
							data-prepaint-step={index}
							className="absolute inset-0 hidden"
						>
							<PrepaintScene scene={step.scene} texture={texture} />
						</div>
					),
			)}
		</div>
	)
}

/** Props for {@link HeldPrepaint}. @internal */
type HeldPrepaintProps = {
	/**
	 * The scene of the chart at each size, for the step search, from the one
	 * that draws the most ({@link drawableSteps}).
	 */
	sources: readonly PrepaintSource<ScenePart>[]
	/** The texture of the chart, which gives the tile of each bar and wash. */
	texture: ChartTexture
}

/**
 * The prepaint of a chart, built once for the mount: the steps of its layout
 * from the first source that a prepaint can draw ({@link drawableSteps}). The
 * step search reads the layout at many widths, so a render before the
 * measure, such as the render of a legend toggle, does not run it again. The
 * server render and the hydration render each build it from the same props,
 * so the markup agrees.
 *
 * @internal
 */
export function HeldPrepaint({ sources, texture }: HeldPrepaintProps) {
	const [node] = useState(() => <ChartPrepaint steps={drawableSteps(sources)} texture={texture} />)

	return node
}
