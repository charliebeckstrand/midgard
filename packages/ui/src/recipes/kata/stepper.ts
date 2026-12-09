/**
 * Stepper kata: the unit of the `<Stepper>` family. The root slot `base` is the
 * row of steps. `step` is a step, `item` is the `li` around a step button, and
 * `item.button` is that button. `title`, `separator`, and `content` are the
 * other parts of a step. `indicator` is the marker of a step, and
 * `indicator.fill`, `indicator.glyph`, and `indicator.check` are the parts in
 * it. The `skeleton` form is an extra.
 *
 * `orientation` is a responsive axis of the row only. Each value writes the
 * same properties, so a breakpoint replaces each one. The row projects its
 * axis onto its parts through custom properties (`stepAxis`), and each part
 * reads them with static classes. Thus no part reads the orientation of the
 * stepper, and a class that a consumer gives a part still wins. Tailwind scans
 * whole class literals, and `ui/tailwind.css` lists each prefixed form in an
 * `@source inline(...)` line.
 *
 * `interactive` is true when the steps are buttons. A title reads it from the
 * list of an interactive row (`stepper-list`).
 */
import type { VariantProps } from '../../core/recipe'
import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, kokkaku, narabi, sen } from '../kiso'

const { cursor, disabled } = hannou
const { text } = iro
const { travel } = kasane
const { size } = ji
const { flex } = narabi
const { border, focus, forced } = sen

/**
 * The text of a horizontal step can be wider than its column, centered on the indicator, so that a short description
 * stays on one line. The text sits below the rule, so the indicators and the rule do not move. Only from a 64rem row,
 * where each step is 8rem wide. There, the pitch of two indicators is the free width of the row over the count of
 * gaps (`--stepper-count`). The text of the first step starts at the edge of the row, 4rem before its indicator. So
 * the text is at most 12rem, and at most two thirds of 4rem plus the pitch: then the text of two adjacent steps
 * cannot touch. A narrower row keeps the text in the column.
 *
 * The row writes the widths as custom properties for its orientation, and the title and the description read them
 * (`textWidth`). The description is a static slot, so it cannot read the orientation of the stepper.
 */
const wideText = {
	horizontal:
		'[--stepper-text:max-content] [--stepper-text-max:100%] [--stepper-text-wide:min(12rem,(4rem+(100cqi-8rem)/max(var(--stepper-count,1)-1,1))*2/3)]',
	vertical: '[--stepper-text:auto] [--stepper-text-max:none] [--stepper-text-wide:none]',
}

/** The width of the title and of the description of a step (`wideText`). */
const textWidth =
	'w-(--stepper-text,auto) max-w-(--stepper-text-max,none) @5xl/stepper:max-w-(--stepper-text-wide,none)'

/**
 * The first and the last steps of a horizontal row meet its edges, so their text does not go past them. Auto margins
 * center text that fits the column. Text wider than the column goes to the cross start of the step, because an auto
 * margin with no free space is 0. That start is the outer edge of the first step. The last step wraps in reverse, so
 * its cross start is the inline end: the outer edge in each reading direction.
 *
 * The rules set custom properties on the `li` of the step, and the step and its text read them. A selector with a
 * `:first-child` or a `:last-child` before a descendant would make the browser restyle each descendant of the row
 * when a step is added or removed.
 */
const edgeText = {
	horizontal:
		'[&>li:is(:first-child,:last-child)]:[--stepper-edge:auto] [&>li:last-child]:[--stepper-wrap:wrap-reverse]',
	vertical:
		'[&>li:is(:first-child,:last-child)]:[--stepper-edge:0px] [&>li:last-child]:[--stepper-wrap:nowrap]',
}

/** The edge margin of the text of a step (`edgeText`), 0 on a step that is not at an edge. */
const edgeMargin = 'mx-[var(--stepper-edge,0)]'

/**
 * The layout of the parts on each axis, as custom properties of the row. A horizontal step is a column of the
 * indicator and the text (`--stepper-flow`), and its content column dissolves (`--stepper-content`). A vertical step
 * is a row with the content column beside the indicator, and a vertical row has no rule (`--stepper-rule`). The vertical
 * gap of a step reads `--ui-stepper-gap`, which the row sets at its density step.
 */
const stepAxis = {
	horizontal:
		'[--stepper-flow:column] [--stepper-content:contents] [--stepper-rule:block] [--stepper-step-min:--spacing(20)] [--stepper-step-w:--spacing(32)] [--stepper-item-w:auto] [--stepper-step-gap:--spacing(0.5)] [--stepper-step-y:0px] [--stepper-align:center] [--stepper-title-top:--spacing(2)]',
	vertical:
		'[--stepper-flow:row] [--stepper-content:flex] [--stepper-rule:none] [--stepper-step-min:auto] [--stepper-step-w:100%] [--stepper-item-w:100%] [--stepper-step-gap:var(--ui-stepper-gap)] [--stepper-step-y:--spacing(1)] [--stepper-align:start] [--stepper-title-top:0px]',
}

export const k = defineKata(
	{
		// The row is a stacking context, so a step can go under the other steps while
		// its mark travels, and stay over the surface of the stepper.
		base: ['flex w-full items-start', travel.group, dan.gap.scale.lg, dan.gap.stepper],
		responsive: {
			orientation: {
				// No inline padding: the first and the last step columns meet the edges of the row. A horizontal
				// row is the container that the text of a step measures against, so it takes the width of its host
				// and adds no width of its own. A vertical row is no container, so a host can fit its content.
				horizontal: [
					'flex-row ps-0 pe-0 py-0 @container/stepper',
					edgeText.horizontal,
					wideText.horizontal,
					stepAxis.horizontal,
				],
				vertical: [
					'flex-col ps-0 pe-4 py-4 @container-normal/stepper',
					edgeText.vertical,
					wideText.vertical,
					stepAxis.vertical,
				],
			},
		},
		slots: {
			/**
			 * A horizontal step is 8rem wide where the row has the space, and shrinks to
			 * 5rem where it does not, so that a narrow row does not overlap its steps
			 * (`stepAxis`). Its title and description then wrap in the narrower column.
			 * The gap of a horizontal step keeps one size at each density step.
			 *
			 * A step that is not a button is an item of the row for the stacking of its
			 * mark (`kasane.travel`). A step button is not: its `li` is (`item`).
			 */
			step: {
				base: [
					flex.row,
					'group relative first:pt-0',
					// The last step of a horizontal row wraps in reverse (`edgeText`).
					'[flex-wrap:var(--stepper-wrap,nowrap)]',
					'outline-none',
					...disabled.base,
					...cursor,
					...border.color.subtle,
					'[flex-direction:var(--stepper-flow)] min-w-(--stepper-step-min) w-(--stepper-step-w)',
					'gap-(--stepper-step-gap) py-(--stepper-step-y) [text-align:var(--stepper-align)]',
				],
				// A step that is not a button shows the default cursor, and goes under the
				// other steps while its mark travels.
				interactive: { true: '', false: ['cursor-default', travel.under] },
			},
			/**
			 * The `li` around an interactive step button. It takes the place of the step
			 * in the row, so it carries the width bounds and the vertical padding of the
			 * step, and the button fills it. The button is always the first child of its
			 * `li`, so the `first:` rule of a vertical step must read the `li`.
			 *
			 * The `li` is an item of the row (`kasane.travel`), so the fill of its
			 * indicator paints under the glyph of the step. While the fill travels, the
			 * `li` goes under the other steps, so their glyphs paint over the fill. The
			 * `li` takes the rule and the button does not: the box of an `li` would paint
			 * over a button that goes under, and take the hover and the press of it.
			 */
			item: {
				base: [
					'flex first:pt-0',
					'min-w-(--stepper-step-min) w-(--stepper-item-w) py-(--stepper-step-y)',
					travel.under,
				],
				slots: {
					/** The step button inside an `li`. The `li` holds the vertical padding of the step. */
					button: 'py-0',
				},
			},
			title: [
				size.sm,
				'font-semibold',
				'leading-none',
				...text.muted,
				textWidth,
				edgeMargin,
				'mt-(--stepper-title-top)',
				// The current step of an interactive row (`stepper-list`). The `in-` variant adds no specificity.
				...mode(
					'in-data-[slot=stepper-list]:group-data-[state=current]:text-zinc-950',
					'dark:in-data-[slot=stepper-list]:group-data-[state=current]:text-white',
				),
				// An invalid step (`data-invalid`): the error color in each state. It has one more variant than each
				// state class, so it wins by specificity.
				...mode(
					'group-data-invalid:group-data-[state]:text-red-600',
					'dark:group-data-invalid:group-data-[state]:text-red-500',
				),
				// A step button brightens on hover like the dot, but from a more legible resting shade: the dot's dim
				// shade would fail AA contrast as text. A display-only step is an `li`, which is never enabled.
				...mode(
					'group-enabled:group-hover:group-not-data-[state=current]:text-zinc-600',
					'dark:group-enabled:group-hover:group-not-data-[state=current]:text-zinc-300',
				),
				// An invalid step keeps the error color on hover.
				...mode(
					'group-enabled:group-hover:group-data-invalid:group-data-[state]:text-red-600',
					'dark:group-enabled:group-hover:group-data-invalid:group-data-[state]:text-red-500',
				),
			],
			/**
			 * The negative margins run the rule under the steps on each side, out to
			 * their indicators. With the `lg` gap of the row on each side, `min-w-20`
			 * keeps a gap between the boxes of two steps on a narrow row. The gap is 16px
			 * at `md`. A vertical row has no rule.
			 *
			 * The rule is under each step, also a step that goes under the other steps
			 * while its mark travels (`kasane.travel`), so the mark paints over the rule
			 * that it crosses in each direction.
			 */
			separator: [
				'shrink-0 -mx-12 mt-2.25 min-w-20 -z-2',
				'flex-1',
				'self-start border-t',
				...border.color.default,
				'[display:var(--stepper-rule)]',
			],
			/**
			 * The column of the title and the description beside the indicator of a
			 * vertical step. In a horizontal step the column dissolves, so the title and
			 * the description sit in the step like its direct children.
			 */
			content: ['flex-1 flex-col', dan.gap.scale.xs, '[display:var(--stepper-content)]'],
			/**
			 * The marker of a step. It reads the `data-state` of its step: a completed
			 * step fills green, so it does not read as the current step or an upcoming
			 * step, and the content of the current step paints in white on the blue
			 * fill (`glyph`).
			 * Forced colors remove each fill, so the marker keeps a 1 px outline there,
			 * and an upcoming step does not disappear.
			 */
			indicator: {
				base: [
					'relative',
					flex.inline,
					'justify-center',
					...kokkaku.stepper.indicator,
					...mode('bg-zinc-400', 'dark:bg-zinc-600'),
					forced.outline,
					// The hover and the focus of a step button. A display-only step is an
					// `li`, which is never enabled or focused, so these do not match there.
					'group-enabled:group-hover:bg-zinc-500',
					...focus.parent,
					// The state of the step (`data-state`). Each state class has one more
					// variant than the class that it overrides, so it wins by specificity.
					...mode(
						'group-data-[state=completed]:bg-green-600',
						'dark:group-data-[state=completed]:bg-green-600',
					),
					'group-data-[state=completed]:text-white',
					// Like a solid fill, the hover goes one step darker, so the check gains contrast.
					'group-enabled:group-hover:group-data-[state=completed]:bg-green-700',
					// An invalid step (`data-invalid`): the error color in each state, and on hover. Each class has one
					// more variant than the state class that it overrides.
					...mode(
						'group-data-invalid:group-data-[state]:bg-red-600',
						'dark:group-data-invalid:group-data-[state]:bg-red-500',
					),
					...mode(
						'group-enabled:group-hover:group-data-invalid:group-data-[state]:bg-red-700',
						'dark:group-enabled:group-hover:group-data-invalid:group-data-[state]:bg-red-400',
					),
				],
				slots: {
					/**
					 * The blue fill of the current step. The dark class replaces the dark
					 * fill of the `Mark`, so the fill is blue in each mode. Under
					 * forced colors it fills in `Highlight`, so the current step stays apart
					 * from the outlined markers of the other steps. The error color of an
					 * invalid step is a property of the step, not of the travel, so the fill
					 * stays blue while it travels and fades to the error color when it stops.
					 */
					fill: [
						'z-10 rounded-full',
						...mode('bg-blue-600', 'dark:bg-blue-600'),
						// The current step when it is invalid, at rest.
						...mode(
							'group-data-invalid:not-data-traveling:bg-red-600',
							'dark:group-data-invalid:not-data-traveling:bg-red-500',
						),
						// The fill reads its box before the travel starts, so it has a style in
						// the error color. Only the change to rest fades, so the fill takes the
						// blue at once when the travel starts.
						'motion-safe:not-data-traveling:transition-[background-color]',
						forced.mark,
					],
					/**
					 * The content of the indicator, a number or a glyph. It comes after the fill
					 * in the DOM at the same `z-10`, so it paints above the fill. On the fill
					 * (`data-marked`), it paints in white, so its ink splits at the edge of a
					 * fill that travels across it (`useMarkLabel`). Under forced colors, the
					 * content of the current step sits on `Highlight`, so it takes
					 * `HighlightText`. It does not adjust, so the browser paints no `Canvas`
					 * plate behind it.
					 */
					glyph: [
						'relative z-10 inline-flex',
						'not-forced-colors:data-marked:text-white',
						'forced-colors:group-data-[state=current]:forced-color-adjust-none',
						'forced-colors:group-data-[state=current]:text-[HighlightText]',
					],
					/** The checkmark of a completed step. */
					check: 'size-2.5 stroke-[3.5]',
					/**
					 * The "!" of an invalid step, above the fill, so the problem shows as a mark as well as by color
					 * (WCAG 1.4.1).
					 */
					invalidMark: [
						'absolute inset-0 z-20 flex items-center justify-center',
						size.xs,
						'font-bold leading-none text-white',
					],
				},
			},
			description: [size.sm, ...text.muted, ...iro.on.glass, textWidth, edgeMargin],
			/**
			 * The group of the step panels. The panels add nothing to the intrinsic
			 * width of the stepper. A host that fits a vertical stepper thus keeps one
			 * width from step to step, and the text of a panel wraps at that width.
			 */
			panels: 'contain-inline-size',
		},
		defaults: { interactive: false },
	},
	{ skeleton: kokkaku.stepper },
)

/**
 * The `interactive` axis of the step recipe, which the title of a step does not read.
 *
 * @deprecated The title has no variant. The list of an interactive row gives it the current color, and an enabled
 * step button gives it the hover color.
 */
export type StepperTitleVariants = {
	/** Whether the step is a button. The title does not read it. @defaultValue false */
	interactive?: VariantProps<typeof k>['interactive']
}
