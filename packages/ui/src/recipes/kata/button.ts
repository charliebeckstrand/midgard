import type { ScaleStep } from '../../core/density'
import { defineScale } from '../../core/density'
import type { VariantProps } from '../../core/recipe'
import { defineKata, definePalette } from '../../core/recipe'
import { dan, hannou, iro, kokkaku, narabi, sen, shaku } from '../kiso'

const { cursor, disabled, press } = hannou
const { extended, hover, palette } = iro
const { button } = kokkaku
const { flex } = narabi
const { focus, forced, ring } = sen

/**
 * The bare variant. Icon-only floor: a square pad per step keeps an icon-only
 * bare button even-sided. `not-data-has-label` yields to the base padding once
 * a label is present. A held-down bare button (`data-active`) takes a wash of
 * its text, as the fill of a soft zinc button, and keeps its size.
 */
const bare = [
	focus.inset,
	dan.space.button.bare,
	'data-active:bg-current/15',
	'forced-colors:data-active:outline-solid forced-colors:data-active:outline-1',
]

/**
 * The `inherit` entry of a variant that does not fill the button: the text
 * around it, with a wash of that text on hover. A surface whose text loses
 * contrast on that wash sets its own wash in `--ui-inherit-wash`, as a solid
 * Alert does.
 */
const inherit =
	'text-inherit not-disabled:not-data-disabled:hover:bg-(--ui-inherit-wash,color-mix(in_oklab,currentColor_15%,transparent))'

/** The colors of a flush button: those of a bare button, at rest and on hover. */
const flush = [{ flush: { ...palette.bare, ...extended.bare } }, { flush: hover.bare }] as const

export const k = defineKata(
	{
		base: [
			'relative isolate',
			'touch-manipulation',
			...press,
			flex.inline,
			'justify-center',
			'w-fit shrink-0',
			'font-semibold',
			...disabled.base,
			...cursor,
			// Each step is in a stepped `density-*` class: the button takes the step of
			// its nearest density scope, and an explicit `size` makes the button its own
			// scope. Five values give the steps from `xs` to `xl`, so the size scale is
			// `xs` to `xl` (`scale`). Square padding (`p`) keeps an icon-only button
			// even-sided, and it is 2 px more than `py`, so the square is as tall as a
			// labeled button (`core/density/geometry.ts`).
			// When a text label is present the component sets `data-has-label`, which
			// overrides `py` with the matching control step. A labeled button thus
			// aligns with the Input and Select chrome of the same size (md → 38px).
			dan.text.chip,
			...shaku.icon.slot.base,
			dan.gap.button,
			dan.space.button.base,
			dan.radius.button,
			dan.space.button.label,
			// A Kbd child sizes itself in a button: its own recipe selects a parent with
			// `data-variant`, which Button always writes. See `kata/kbd.ts`.
		],
		// A solid or a soft button has only its fill as an edge. Forced colors
		// remove the fill, so the button takes the outline of a surface.
		variant: {
			solid: [focus.ring, forced.outline],
			soft: [focus.inset, forced.outline],
			outline: [...ring.line[1].inset, focus.inset],
			plain: focus.inset,
			bare,
			// A bare button whose padding takes no room: a negative margin cancels
			// it, so the glyph or the label lines up with the content around it. The hit
			// area centers on the box, so it keeps its floor (`TouchTarget`).
			flush: [...bare, dan.space.button.flush.icon, dan.space.button.flush.label],
		},
		// The colors at rest in the standard and the extended hues, and the hover,
		// from the palette of iro. A flush button takes the colors of a bare one.
		// `inherit` takes the text color around the button. A text color cannot
		// fill a button, so a solid or a soft button with `inherit` paints the
		// fill of zinc, the default color.
		palette: definePalette(palette, extended, hover, ...flush, {
			solid: { inherit: [palette.solid.zinc, hover.solid.zinc] },
			soft: { inherit: [palette.soft.zinc, hover.soft.zinc] },
			outline: { inherit },
			plain: { inherit },
			bare: { inherit },
			flush: { inherit },
		}),
		defaults: { variant: 'solid', color: 'zinc' },
	},
	{ skeleton: button },
)

/** The size scale of {@link Button}: the steps of its text, gap, padding, radius, and skeleton box. */
export const scale = defineScale(
	dan.text.chip,
	dan.gap.button,
	dan.space.button.base,
	dan.radius.button,
	dan.size.button.base,
	dan.size.button.width,
)

/** Recipe variant props for {@link Button}: the styling axes its kata exposes (`variant`, `color`) and the `size` step, for consumers composing custom slots. */
export type ButtonVariants = Omit<VariantProps<typeof k>, 'variant' | 'color'> & {
	/**
	 * The fill style of the button. When the prop is unset in a surface that sets
	 * a variant, such as the actions of an alert, the button takes that variant.
	 * `flush` is a `bare` button whose padding takes no room, so its content lines
	 * up with the content around it.
	 * @defaultValue 'solid'
	 */
	variant?: VariantProps<typeof k>['variant']
	/**
	 * The palette color of the button. When the prop is unset in a surface that
	 * sets a color, the button takes that color. `inherit` takes the text color
	 * around the button. A text color cannot fill a button, so a solid or a soft
	 * button with `inherit` takes the fill of `zinc`.
	 * @defaultValue 'zinc'
	 */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale>
}
