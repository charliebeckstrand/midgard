/**
 * Chart kata: the sheet of every chart in the chart module. Many files read
 * it with no call, so it stays a plain object. The series palette, the shared
 * inks, and the readout touch posture come from the kiso `zu` bundle, which
 * the map kata reads too. The reveal motion comes from `ugoki`. This sheet adds the chart's own
 * chrome: the axis title, the tick labels, the marker stroke, the focus ring,
 * and the spark posture.
 */

import { defineScale } from '../../core/density'
import { mode } from '../../core/recipe'
import type { SeriesSlot } from '../kiso'
import { dan, hannou, iro, kokkaku, narabi, sen, ugoki, zu } from '../kiso'

const { text } = iro

const { overscroll } = narabi

const { palette, ink, touch } = zu

/**
 * The rendering of each chart text: the glyphs at the fractions of a pixel
 * that the font gives. With font hinting, as a Linux screen can set, the
 * browser otherwise rounds each advance to a whole pixel. The table of text
 * widths (`utilities/text-extent.ts`) then does not give the drawn width, and
 * the chart measures the text in the DOM after hydration.
 */
const exactText = '[text-rendering:geometricPrecision]'

/** The muted ink of SVG text: a tick label and an axis title. */
const mutedFill = mode('fill-zinc-500', 'dark:fill-zinc-400')

/** The fill of a heatmap cell with no datum, one step off the surface. */
const emptyCellFill = mode('fill-zinc-100', 'dark:fill-zinc-800')

/** A named chart color slot: the eight categorical slots plus `zinc`. */
export type ChartColorSlot = SeriesSlot

export const k = {
	/** The categorical series palette, from `zu` (see its CVD validation notes). */
	series: palette.series,
	/** The fixed categorical slot order; a series keeps its slot when siblings toggle. */
	order: palette.order,
	/** Hairline gridlines, one step off the surface. */
	grid: ink.grid,
	/**
	 * The track behind each bar of a bar chart (`track` of BarChart). The hatch (`hatch`) is one step
	 * firmer than the grid. The track (`area`) does not show under forced colors:
	 * there each bar fills with a hatched tile and has no edge, so a hatch behind
	 * the bar hides where it ends.
	 */
	barTrack: {
		hatch: mode('stroke-zinc-300', 'dark:stroke-zinc-700'),
		area: 'forced-colors:hidden',
		/**
		 * The cells under cell bars (`cells` of BarChart), in the no-data fill of a heatmap cell, one
		 * step off the surface. The cells that a bar does not light show as empty. Under forced colors
		 * they stay: each is a shape of its own, so it hides no bar end. There each takes the ground
		 * and a `GrayText` edge, so an empty cell reads as an empty slot beside the hatched lit cells.
		 */
		cell: [
			...emptyCellFill,
			'forced-color-adjust-none',
			'forced-colors:fill-[Canvas]',
			'forced-colors:stroke-[GrayText]',
		],
	},
	/** The neutral fill of a heatmap cell with no datum, one step off the surface. */
	emptyCell: emptyCellFill,
	/** The axis baseline (`line`) and its value-axis title (`title`). */
	axis: {
		/** The axis baseline, a step firmer than the grid. */
		line: ink.axis.line,
		/** SVG value-axis title ink: a step smaller and firmer than the ticks it names. */
		title: ['text-xs', 'font-medium', exactText, ...mutedFill],
	},
	/** SVG tick-label ink: muted, tabular for vertical alignment. */
	tick: ['text-sm', 'tabular-nums', exactText, ...mutedFill],
	/** Legend / tooltip label ink (HTML text; marks carry the color, text never does). */
	label: ['text-sm text-start', 'leading-tight', ...text.muted],
	/** The parts of a legend: `text`, `exact`, `off`, and the list of the entries that do not fit (`overflow`). */
	legend: {
		/**
		 * The text of a legend entry: its label and the value after it, on one
		 * baseline, apart by the gap of the button that holds them. The button
		 * centers its swatch against the row. Each box has its own line height, so
		 * centered boxes would set the two texts on different baselines. The box
		 * grows to the width of a stretched switch, so a name that grows puts the
		 * readout on the end edge of the switch.
		 */
		text: ['flex min-w-0 grow items-baseline', dan.gap.button],
		/**
		 * The rendering of the name of a legend entry. The server cuts a capped
		 * row from the table of text widths, so each name draws at the fractions
		 * of a pixel that the font gives, as each chart text does. A button resets
		 * the rendering of its text, so the name takes the class, not the row.
		 */
		exact: exactText,
		/** The list of the entries that do not fit, in the popover of the overflow button. */
		overflow: [
			'flex max-h-64 max-w-xs flex-col items-stretch touch-gap-y-0.5 overflow-y-auto',
			overscroll.contain,
		],
		/**
		 * The look of a legend entry that is toggled off. Each part is inside the
		 * switch of its entry, and the switch has `aria-pressed="false"` while the
		 * entry is off. Thus each part reads the state of its switch, and the look
		 * cannot disagree with the state. The label strikes through and dims, a
		 * readout or a description dims, and a key dims more.
		 */
		off: {
			label: ['in-[[aria-pressed=false]]:line-through', 'in-[[aria-pressed=false]]:opacity-60'],
			detail: 'in-[[aria-pressed=false]]:opacity-60',
			key: 'in-[[aria-pressed=false]]:opacity-40',
		},
		/**
		 * The ink of a key whose mark keeps its hue under forced colors. Forced
		 * colors do not change the stroke of a line or the fill of a disc, so the
		 * key keeps the hue too, and the reader can match the two. A solid key
		 * fills with the hue, and a dashed key runs in it. A key of a textured mark
		 * does not take this: the mark and the key take the tile.
		 */
		ink: {
			solid: 'forced-color-adjust-none forced-colors:bg-current',
			dashed: 'forced-colors:[--swatch-ink:currentColor]',
		},
	},
	/**
	 * Tooltip value ink: the type of {@link k.label}, with tabular figures. Only
	 * the ink is stronger, so the value leads and the row reads as one line.
	 */
	value: ['text-sm text-start', 'leading-tight', 'tabular-nums', 'font-medium', ...text.default],
	/**
	 * The label inside a slice. It fills in the label ink of its slot, white on
	 * the fill of the slice. Forced colors replace the fill of a slice with a
	 * tile on `Canvas`, so under forced colors the label fills in `CanvasText`,
	 * with a halo in `Canvas` that parts it from the lines of the tile.
	 */
	segment: [
		'[paint-order:stroke] [stroke-linejoin:round]',
		'forced-colors:fill-[CanvasText] forced-colors:stroke-[Canvas] forced-colors:stroke-3',
	],
	/**
	 * The callout of a category reference (`mark: 'callout'`): the box that
	 * anchors its badge at a point of the drawing (`anchor`), and the badge
	 * (`badge`). The box takes the width of its content, so a badge near the
	 * right edge of the drawing does not wrap.
	 */
	callout: {
		anchor: 'absolute w-max',
		badge: 'whitespace-nowrap tabular-nums',
	},
	/** The paint beside a mark: the ink of its label (`label`) and the stroke of a point marker (`stroke`). */
	mark: {
		/**
		 * The ink of an SVG label beside a mark or a rule: small, semibold, and tabular.
		 * The `ink` of the series or the rule fills it. A halo in the surface fill
		 * paints under the glyphs, so a label stays legible where it crosses a line,
		 * a rule, or a mark.
		 */
		label: [
			'text-xs',
			'font-semibold',
			'tabular-nums',
			exactText,
			'stroke-3',
			'[stroke-linejoin:round]',
			'[paint-order:stroke]',
			...ink.surface,
		],
		/**
		 * The value after the name in the standing label of a reference rule: one
		 * weight lighter, so the name leads. It takes the ink of its rule, as the
		 * name does, unless the rule sets its own `valueColor`.
		 */
		value: ['font-medium'],
		/**
		 * The face of {@link k.mark.label} with no ink: its size, weight, and
		 * figures. A chart measures the text of a standing label in it.
		 */
		face: ['text-xs', 'font-semibold', 'tabular-nums', exactText],
		/**
		 * Point-marker stroke: the fill of the surface under the chart, so a dot stays legible
		 * where it crosses an opaque mark or another dot. A white ring in dark mode showed as
		 * a halo on each dot.
		 */
		stroke: ink.surface,
	},
	/**
	 * The hit layer of the plot. Under the `'click'` trigger, the pointer hook sets
	 * `data-hit` on the layer while the pointer is on a mark that a click reads.
	 * The attribute gives the layer the pointer cursor.
	 */
	hit: ['data-hit:cursor-pointer'],
	/**
	 * The keyboard focus rings. The plot region takes an inset ring over its
	 * drawing when arrow-key navigation is enabled. A box that clips, such as the
	 * content box of a dashboard tile, would cut an outset ring, and a plot
	 * often fills its box. The range legend's scale-bar slider keeps the outset
	 * ring, whose gap reads against each stop of its gradient.
	 */
	focus: { plot: sen.focus.overlay, track: sen.focus.ring },
	/**
	 * The mark on a heatmap cell: the cell under the pointer or the keyboard
	 * cursor, and the selected cell. The `ring` takes the `zu` selection ink, so
	 * a dashboard marks a picked heatmap cell and a picked map region in one ink.
	 * The `halo` in the surface fill parts the ring from the cell. One of the two
	 * therefore stands apart from any fill: the ring from a pale cell, and the
	 * halo from a dark one.
	 */
	selected: { ring: ink.selected, halo: ink.surface },
	/** The seat chart's majority line: the strong ink, so it stands out from the seats of every party. */
	majority: mode('stroke-zinc-950', 'dark:stroke-white'),
	/**
	 * The range legend's scale-bar slider track. It paints only with its gradient,
	 * which forced colors remove. Forced colors do not change the fill of a cell
	 * or a region, so the cells keep the hues of the scale, and the track keeps
	 * its gradient too, so that the reader can match a cell to the scale. It keeps
	 * an outline in `CanvasText` there.
	 */
	track: [sen.forced.outline, 'forced-color-adjust-none forced-colors:outline-[CanvasText]'],
	/**
	 * The touch rule of the range legend's track, by its layout (`hannou.drag`).
	 * A finger scrubs the bar along its axis and pans the page across it. A
	 * `flat` bar lies horizontal at every width. An `sm` or `lg` bar turns to
	 * stand vertical from that container breakpoint, and its rule turns with it.
	 */
	drag: {
		flat: hannou.drag.horizontal,
		sm: hannou.drag.standing.sm,
		lg: hannou.drag.standing.lg,
	},
	/**
	 * The range legend's hover arrow: foreground ink (via `currentColor`), so the
	 * class glyph reads over the panel. The track does not adjust its colors, so
	 * the arrow adjusts its own again.
	 */
	arrow: [text.default, 'forced-color-adjust-auto'],
	/** The range legend's probe marker: a white tick with a 1 px edge, so it reads over any stop of the scale. */
	marker: ['absolute bg-white shadow-sm ring-black/20', ...sen.ring.line[1].outset],
	/**
	 * The drawing SVG's pointer posture at the resolved tier: at spark the whole
	 * drawing goes inert. A sparkline is read-only, so no mark hover styling,
	 * cursor, or hit target can engage. The descendant rule is the load-bearing
	 * half. The hit layers re-enable themselves through `pointerEvents="all"` /
	 * `"stroke"` presentation attributes. Those attributes win over an inherited
	 * `pointer-events: none`, but lose to any author CSS rule. Wider tiers add
	 * nothing.
	 */
	drawing: (spark: boolean) => (spark ? ['pointer-events-none', '**:pointer-events-none'] : []),
	/**
	 * The box of the prepaint that scales the real line marks with a `viewBox`.
	 * Each stroke keeps the width in px that the measured stroke has.
	 */
	scaledLines: '**:data-[slot=chart-line]:[vector-effect:non-scaling-stroke]',
	/** The touch posture of a root: no text selection under a hold (`readout`), and no double-tap wait (`tap`). */
	touch: {
		/** The root of a readout surface, from `zu`, which the map kata reads too. */
		readout: touch.readout,
		/**
		 * The root of a chart, whose marks take a tap. It turns off the double-tap
		 * zoom, so a tap lands without the wait for a second tap. A pan and a pinch
		 * still work.
		 */
		tap: ['touch-manipulation'],
	},
	/** Motion vocabulary for the mount reveals, from `ugoki`. `chart-motion.ts` composes the chart's timings from it. */
	motion: { mark: ugoki.mark, duration: ugoki.duration, ease: ugoki.ease },
	/**
	 * The CSS entry of the first marks of a chart that the client mounts. Each
	 * class acts only in the entry window of its group (`useChartEntryWindow`),
	 * through `in-data-entry`: the transition, and the `@starting-style` that it
	 * leaves. Each mark takes a transition and a from state. The timing of each
	 * transition is the timing of its Motion reveal, and `chart-entry.test.ts`
	 * holds the two equal. A heatmap cell has no Motion reveal. It keeps its own
	 * fill transition, so its key gives only the from state.
	 * A from state that Motion also writes inline at rest takes `!`, because an
	 * inline style beats a `@starting-style` rule.
	 */
	entry: {
		/** The grow of a bar from its baseline end: `BAR_GROW`. */
		barGrow: {
			transition: 'motion-safe:in-data-entry:[transition:scale_400ms_cubic-bezier(0,0,0.58,1)]',
			from: {
				vertical: 'motion-safe:in-data-entry:starting:[scale:1_0]',
				horizontal: 'motion-safe:in-data-entry:starting:[scale:0_1]',
			},
		},
		/**
		 * The clip of a cell bar that opens from its baseline end: `BAR_GROW`. The
		 * bar gives its steps as its timing function.
		 */
		cellReveal: {
			transition: 'motion-safe:in-data-entry:[transition:clip-path_400ms_cubic-bezier(0,0,0.58,1)]',
			from: {
				up: 'motion-safe:in-data-entry:starting:[clip-path:inset(100%_0%_0%_0%)_fill-box]!',
				down: 'motion-safe:in-data-entry:starting:[clip-path:inset(0%_0%_100%_0%)_fill-box]!',
				right: 'motion-safe:in-data-entry:starting:[clip-path:inset(0%_100%_0%_0%)_fill-box]!',
				left: 'motion-safe:in-data-entry:starting:[clip-path:inset(0%_0%_0%_100%)_fill-box]!',
			},
		},
		/**
		 * The draw of a solid line along its own length: `LINE_DRAW`. The dash
		 * starts at zero length, so the stroke paints only the cap at its start.
		 */
		lineDraw: [
			'motion-safe:in-data-entry:[transition:stroke-dasharray_700ms_cubic-bezier(0.42,0,0.58,1)]',
			'motion-safe:in-data-entry:starting:[stroke-dasharray:0_1]',
		],
		/** The wipe of the clip that a dashed line reveals under: `LINE_DRAW`. */
		lineWipe: [
			'motion-safe:in-data-entry:[transition:scale_700ms_cubic-bezier(0.42,0,0.58,1)]',
			'motion-safe:in-data-entry:starting:[scale:0_1]',
		],
		/** The fade of an area wash: `AREA_FADE`. */
		areaFade: [
			'motion-safe:in-data-entry:[transition:opacity_500ms_cubic-bezier(0,0,0.58,1)_150ms]',
			'motion-safe:in-data-entry:starting:opacity-0!',
		],
		/** The pop of a point marker, after its line draws: `POINT_POP`. */
		pointPop: [
			'motion-safe:in-data-entry:[transition:scale_250ms_cubic-bezier(0,0,0.58,1)_700ms,opacity_250ms_cubic-bezier(0,0,0.58,1)_700ms]',
			'motion-safe:in-data-entry:starting:[scale:0]',
			'motion-safe:in-data-entry:starting:opacity-0!',
			'[transform-box:fill-box] origin-center',
		],
		disc: {
			/** The pop of a scatter disc from its center, with no line to wait for: `DISC_POP`. */
			pop: [
				'motion-safe:in-data-entry:[transition:scale_250ms_cubic-bezier(0,0,0.58,1)]',
				'motion-safe:in-data-entry:starting:[scale:0]',
				'[transform-box:fill-box] origin-center',
			],
		},
		/** The fade of a value label or a callout, on the beat of the point markers: `LABEL_FADE`. */
		labelFade: [
			'motion-safe:in-data-entry:[transition:opacity_250ms_cubic-bezier(0,0,0.58,1)_700ms]',
			'motion-safe:in-data-entry:starting:opacity-0!',
		],
		cell: {
			/**
			 * The no-data neutral that the color of a heatmap cell washes in from.
			 * The cell keeps its own fill transition, which also crossfades a later
			 * data change, so this key holds only the from state.
			 */
			wash: [
				'motion-safe:in-data-entry:starting:fill-zinc-100',
				'dark:motion-safe:in-data-entry:starting:fill-zinc-800',
			],
		},
		/**
		 * The rise of a reference rule from the baseline to its value:
		 * `REFERENCE_RISE`. The rule gives its offset as `--chart-rise`.
		 */
		referenceRise: {
			transition:
				'motion-safe:in-data-entry:[transition:translate_500ms_cubic-bezier(0,0,0.58,1)_200ms]',
			from: {
				vertical: 'motion-safe:in-data-entry:starting:[translate:0_var(--chart-rise)]',
				horizontal: 'motion-safe:in-data-entry:starting:[translate:var(--chart-rise)_0]',
			},
		},
		/** The entry of a pie. */
		slice: {
			/**
			 * The sweep of the mask that uncovers a pie clockwise: `SLICE_SWEEP`.
			 * The dash starts at zero length, so the mask hides the whole pie.
			 */
			sweep: [
				'motion-safe:in-data-entry:[transition:stroke-dasharray_800ms_cubic-bezier(0.42,0,0.58,1)]',
				'motion-safe:in-data-entry:starting:[stroke-dasharray:0_1]',
			],
			/**
			 * The fade of a segment label or a callout of a pie as the sweep
			 * uncovers its slice: `SLICE_FADE`. The label gives its delay.
			 */
			fade: [
				'motion-safe:in-data-entry:[transition:opacity_300ms_cubic-bezier(0,0,0.58,1)]',
				'motion-safe:in-data-entry:starting:opacity-0!',
			],
		},
	},
	skeleton: kokkaku.chart,
} as const

/** The size scale of {@link ChartSkeleton}: the steps of the block height that it takes with no ratio. */
export const scale = defineScale(dan.size.chart)
