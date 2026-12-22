'use client'

import type { ReactNode } from 'react'
import { useId, useState } from 'react'
import { cn } from '../../../../core/cn'
import { clientWidthFrom } from '../../../../utilities/client-width-from'
import { rangeKeys } from '../../../../utilities/range-keys'
import type { ChartTexture } from '../use-chart-texture'
import type { BarPart } from './bar'
import { BarView } from './bar'
import type { CalloutPart } from './callout'
import { CalloutView } from './callout'
import type { CellPart } from './cell'
import { CellView } from './cell'
import type { DiscPart } from './disc'
import { DiscView } from './disc'
import { PREPAINT_DRAWING } from './drawing'
import type { FittedPart, PrepaintPart, PrepaintSource, PrepaintStep } from './engine'
import { prepaintSteps } from './engine'
import type { LabelPart } from './label'
import { LabelView } from './label'
import type { LinesPart } from './lines'
import { LinesView } from './lines'
import type { PointPart } from './point'
import { PointView } from './point'
import type { ReferencePart } from './reference'
import { ReferenceView } from './reference'
import type { RulePart } from './rule'
import { RuleView } from './rule'
import type { TextPart } from './text'
import { TextView } from './text'
import type { TrackPart } from './track'
import { TrackView } from './track'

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
	| TrackPart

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
	track: { view: TrackView, placed: false },
}

/**
 * The most steps that a prepaint of the drawing draws. Each step draws the
 * chrome and the marks of the whole chart, so a chart whose layout changes at
 * many widths draws no prepaint, and its box stays empty until it has a width.
 *
 * @internal
 */
const MAX_PREPAINT_STEPS = 12

/**
 * The most steps that a prepaint of the plot text draws ({@link
 * cappedSteps}). A step of the text draws only its labels and
 * its rule pieces, about a quarter of the markup of a step of the drawing, so
 * the text takes about the markup of {@link MAX_PREPAINT_STEPS} steps of the
 * drawing. The labels take a new spot at more widths than the marks do.
 *
 * @internal
 */
export const MAX_TEXT_PREPAINT_STEPS = 48

/** The name of the query container of the prepaint: the drawing box. @internal */
export const PREPAINT_CONTAINER = 'chart-prepaint'

/**
 * The size of the drawing box that each length of the prepaint reads
 * (`cssLength`). The measure rounds the plot box to whole px, and the
 * measured SVG takes that size at the top left of the box. A plot box can take
 * a part of a pixel, such as in a dashboard tile, whose rows are a share of the
 * width of the board. Each length thus reads the box rounded in the same way,
 * so no label moves when the measured SVG takes the place of the prepaint.
 *
 * @internal
 */
const DRAWING_SIZE = cn(
	'[--chart-drawing-width:round(100cqw,1px)] [--chart-drawing-height:round(100cqh,1px)]',
)

/** Props for {@link PrepaintSteps}. @internal */
type PrepaintStepsProps<Part extends PrepaintPart> = {
	steps: PrepaintStep<Part>[]
	/** The texture of the chart, which gives the tile of each bar, wash, and slice. */
	texture: ChartTexture
	/** The drawing of the fitted scene of one step. */
	scene: (scene: FittedPart<Part>[]) => ReactNode
}

/** Props for {@link ChartPrepaint}. @internal */
type ChartPrepaintProps = Omit<PrepaintStepsProps<ScenePart>, 'scene'>

/**
 * The style that shows one step of each prepaint: a step shows from its first
 * width to the first width of the next step. Each query starts at
 * {@link clientWidthFrom} of its width. A rule selects only the steps of its
 * own prepaint, so two charts do not share a rule.
 *
 * @internal
 */
export function stepRules(id: string, steps: readonly { from: number }[]): string {
	return steps
		.map((step, index) => {
			const next = steps[index + 1]

			const range = [
				index > 0 && `(width >= ${clientWidthFrom(step.from)}px)`,
				next && `(width < ${clientWidthFrom(next.from)}px)`,
			].filter(Boolean)

			const selector = `[data-prepaint="${id}"][data-prepaint-step="${index}"]`

			return range.length > 0
				? `@container ${PREPAINT_CONTAINER} ${range.join(' and ')}{${selector}{display:block}}`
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
 * The drawing of a chart before its box is measured, in the server markup.
 * Each step of the prepaint ({@link prepaintSteps})
 * draws its fitted scene, and a container query on the drawing box shows the
 * step of its width. Each coordinate is px plus container units, so the
 * drawing sits where the measured drawing draws it, at each size in the step.
 * The chart gives the drawing of a scene.
 *
 * The prepaint draws its parts at rest. Once the box is measured, the frame
 * draws its measured SVG in place of the prepaint. With no step, it draws
 * nothing.
 *
 * @internal
 */
export function PrepaintSteps<Part extends PrepaintPart>({
	steps,
	texture,
	scene,
}: PrepaintStepsProps<Part>) {
	const id = useId()

	if (steps.length === 0) return null

	return (
		<div
			data-slot="chart-prepaint"
			aria-hidden="true"
			className={cn('absolute inset-0', DRAWING_SIZE)}
			style={{ containerType: 'size', containerName: PREPAINT_CONTAINER }}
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
							{...PREPAINT_DRAWING}
							className="absolute inset-0 hidden"
						>
							{scene(step.scene)}
						</div>
					),
			)}
		</div>
	)
}

/**
 * The prepaint of a cartesian chart, a point chart, or a heatmap: the steps of
 * {@link PrepaintSteps}, each with the parts of {@link ScenePart}.
 *
 * @internal
 */
export function ChartPrepaint({ steps, texture }: ChartPrepaintProps) {
	return (
		<PrepaintSteps
			steps={steps}
			texture={texture}
			scene={(scene) => <PrepaintScene scene={scene} texture={texture} />}
		/>
	)
}

/** Props for {@link HeldPrepaint}. @internal */
type HeldPrepaintProps = {
	/** The scene of the chart at each size, for the step search. */
	source: PrepaintSource<ScenePart>
	/** The texture of the chart, which gives the tile of each bar and wash. */
	texture: ChartTexture
}

/** Tells if the document holds the element with `id`. A server has no document. */
function hasElement(id: string): boolean {
	return typeof document !== 'undefined' && document.getElementById(id) !== null
}

/**
 * The prepaint that `build` gives, built once for the mount. The step search
 * of a prepaint reads the layout at many widths, so a render before the
 * measure, such as the render of a legend toggle, does not run it again.
 *
 * The hydration render does not build the prepaint, because the page already
 * has it, and the measure removes it. The render finds the box of the server
 * markup by its id, and it gives the box an empty text and
 * `suppressHydrationWarning`. React does not correct a text that differs under
 * that prop, so the box keeps the markup of the server. A hydration render that
 * does not find the box builds the same markup as the server.
 *
 * @internal
 */
export function ServerPrepaint({ build }: { build: () => ReactNode }) {
	const id = useId()

	const [content] = useState(() => (hasElement(id) ? '' : build()))

	return (
		<div id={id} className="contents" suppressHydrationWarning>
			{content}
		</div>
	)
}

/**
 * The prepaint of a chart with one layer: the steps of the layout of `source`
 * ({@link cappedSteps}), in a {@link ServerPrepaint}.
 *
 * @internal
 */
export function HeldPrepaint({ source, texture }: HeldPrepaintProps) {
	return (
		<ServerPrepaint build={() => <ChartPrepaint steps={cappedSteps(source)} texture={texture} />} />
	)
}

/**
 * The steps of the layout of `source`, or none where its decisions change at
 * more than `maxSteps` widths.
 *
 * @internal
 */
export function cappedSteps<Part extends PrepaintPart>(
	source: PrepaintSource<Part>,
	maxSteps = MAX_PREPAINT_STEPS,
): PrepaintStep<Part>[] {
	const steps = prepaintSteps(source, maxSteps)

	return steps.length > maxSteps ? [] : steps
}
