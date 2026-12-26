/**
 * Badge kata: the unit of the inline status/label chip: a `variant` × `color`
 * × `radius` matrix over the signature kasane chrome. The size steps are
 * `density-*` classes in the base, not an axis.
 * Its `color` axis carries the standard hues and the extended hues (rose /
 * violet / sky / orange). The colors come from the palette of iro: the colors at rest,
 * and the hover for a badge that is a link.
 */

import type { ScaleStep } from '../../core/density'
import { defineScale } from '../../core/density'
import type { VariantProps } from '../../core/recipe'
import { defineKata, definePalette } from '../../core/recipe'
import { dan, iro, kasane, kokkaku, narabi, sen, shaku } from '../kiso'

const { extended, hover, palette } = iro
const { rounded } = kasane
const { badge } = kokkaku
const { flex } = narabi
const { focus, forced, ring } = sen

/**
 * The hover wash of a link badge: one compound rule for each variant and color,
 * from the hover of the palette. A Button of the same variant and color takes
 * the same wash.
 */
const linkHover = (['solid', 'soft', 'outline', 'plain'] as const).flatMap((variant) =>
	Object.entries(hover[variant]).map(([color, wash]) => ({
		variant,
		color,
		interactive: true,
		class: wash,
	})),
)

export const k = defineKata(
	{
		base: [
			'group',
			flex.inline,
			'w-fit',
			'font-medium',
			// The ring shows only on keyboard focus, so a label badge, which takes no
			// focus, never shows it.
			focus.ring,
			// A uniform 2px height scale: the type ramp sets the step while
			// vertical padding holds constant (`py-ring-1`), landing xs to xl on
			// 26, 28, 30, 32, and 34px. Badges step 2px with the line height, not
			// Button's 6px, because a Button also steps its vertical padding.
			// Horizontal padding still grows 0.5/step to hold the affix
			// chip-alignment lockstep (`kumi/control/affix.ts`).
			//
			// Each step is in a stepped `density-*` class: the badge takes the step of its
			// nearest density scope, and an explicit `size` makes the badge its own
			// scope. A Loading follows the same scope, so it takes the step of
			// the badge with no projection. A bare icon element carries no size, so
			// the badge projects one onto its icon slots.
			dan.text.chip,
			dan.gap.badge,
			shaku.icon.slot.base,
			'py-ring-1',
			dan.space.badge.base,
		],
		// A solid or a soft badge has only its fill as an edge. Forced colors remove
		// the fill, so the badge takes the outline of a surface.
		variant: {
			solid: forced.outline,
			soft: forced.outline,
			outline: ring.line[1].inset,
		},
		radius: rounded,
		// A badge with an `href` is a link, and it takes the hover wash of its
		// variant and color. The classes are in the compound rules (`linkHover`). A
		// badge with no `href` is a label, so the pointer gets no response from it.
		interactive: {
			true: '',
			false: '',
		},
		// Badge's `color` axis carries the standard set plus the extended hues.
		palette: definePalette(
			{ solid: palette.solid, soft: palette.soft, outline: palette.outline, plain: palette.plain },
			{
				solid: extended.solid,
				soft: extended.soft,
				outline: extended.outline,
				plain: extended.plain,
			},
		),
		// `radius: 'full'` caps swallow horizontal space, so pills read tighter than
		// the base `px` (tuned for the default `radius: 'md'`): most visibly at small
		// sizes. Bump every pill one `px` step (the later class replaces the base
		// one in `tailwind-merge`); the shift stays uniform because the
		// `px` stops jump 0.5 (1.5 → 2 → 2.5), so lifting only the small end would
		// collapse sm onto md's px and kink the scale. Scoped to the pill, so the
		// base scale (and the affix `px` lockstep keyed off it) stays put.
		compound: [{ radius: 'full', class: dan.space.badge.pill }, ...linkHover],
		defaults: { variant: 'solid', color: 'zinc', radius: 'md', interactive: false },
	},
	{
		skeleton: badge,
		/**
		 * The leading pad of a removable chip: an `outline` pill whose suffix is
		 * a `bare` remove Button with no `size`. `BadgeRemovable` builds the
		 * chip of TagInput, QueryChips, and ChatPrompt this way.
		 *
		 * The padding of the button insets its glyph from the trailing edge. So
		 * the leading side takes the `px` of the pill plus the `bare` pad of the
		 * button, and the label sits symmetric with the glyph. The class is gated
		 * on `data-has-suffix`, so a chip with no button keeps the symmetric
		 * `px`. The button takes the step of the chip, so the pad is a stepped
		 * class. `removable-chip-pad.test.ts` holds the sum at each step.
		 */
		removable: dan.space.badge.removable,
		/**
		 * The row of `BadgeRemovableGroup`, a Flex that wraps. The row caps the hit
		 * areas of the remove buttons (`TouchTarget`) at the space between them.
		 * On a fine pointer, the buttons of two rows are the `gap-y-1` of the row and
		 * the `py-ring-1` pad of two chips apart, 10px in all. On a coarse pointer,
		 * the rows are 44px apart (`dan.gap.touch.removable`), so each hit area
		 * takes the floor and meets the hit area of the next row. A plain gap
		 * outranks a stepped one, so `gap-y-1` is off on a coarse pointer.
		 */
		removableGroup: [
			'max-w-full gap-x-1 not-pointer-coarse:gap-y-1 [--touch-target-gap-y:--spacing(2.5)]',
			dan.gap.touch.removable,
			'pointer-coarse:[--touch-target-gap-y:initial]',
		],
	},
)

/** The size scale of {@link Badge}: the steps of its text, gap, padding, and skeleton box. */
export const scale = defineScale(
	dan.text.chip,
	dan.gap.badge,
	dan.space.badge.base,
	dan.space.badge.pill,
	dan.size.badge.base,
	dan.size.badge.width,
)

/** Recipe variant props for {@link Badge}: the styling axes its kata exposes (`variant`, `color`, `radius`, `interactive`) and the `size` step, for consumers composing custom slots. */
export type BadgeVariants = Omit<
	VariantProps<typeof k>,
	'radius' | 'variant' | 'color' | 'interactive'
> & {
	/** The corner radius of the badge. @defaultValue 'md' */
	radius?: VariantProps<typeof k>['radius']
	/** The fill style of the badge. @defaultValue 'solid' */
	variant?: VariantProps<typeof k>['variant']
	/** The palette color of the badge. @defaultValue 'zinc' */
	color?: VariantProps<typeof k>['color']
	/** Marks the badge as a link, which takes a hover wash. @defaultValue false */
	interactive?: VariantProps<typeof k>['interactive']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale>
}
