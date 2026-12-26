/**
 * Column-group band kata: layout for the header row of group bands the Grid
 * draws above its column headers. The band's label tint comes from the
 * {@link Badge} it renders (standard + extended palette). This surface carries
 * the band's flex layout, the `+N` count, and the underline rule with its fill
 * (the `color` axis of `rule`). It also carries the column-manager group
 * editor (`manager`) and its Card outline colors (the `color` axis of `outline`).
 */
import type { PaletteColor } from '../../core/recipe'
import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, iro, kasane, narabi, omote, sen } from '../kiso'

const { grab } = hannou
const { text } = iro
const { rounded } = kasane
const { flex, touch } = narabi
const { bg } = omote
const { focus, forced } = sen

/** The stack of the column-manager group editor, and the list of its zones in it. */
const managerStack = [flex.col, dan.gap.scale.md]

/**
 * The fill for a group's 2px underline rule, keyed by {@link PaletteColor} so a
 * band reads `k({ color }).rule`. Full literals for Tailwind's scanner; the
 * `-600` shade reads over both light and dark surfaces.
 */
const bandColor: Record<PaletteColor, string> = {
	zinc: 'bg-zinc-600',
	red: 'bg-red-600',
	amber: 'bg-amber-600',
	green: 'bg-green-600',
	blue: 'bg-blue-600',
	rose: 'bg-rose-600',
	violet: 'bg-violet-600',
	sky: 'bg-sky-600',
	orange: 'bg-orange-600',
}

/**
 * The neutral fill for a colorless group's underline rule, the band analog of a
 * colorless row group's gray rail. An uncolored (or color-cleared) group therefore
 * keeps its underline in gray rather than dropping it. Full literals for Tailwind's scanner.
 */
const bandNeutral = mode('bg-zinc-950/10', 'dark:bg-white/15')

/**
 * The outline color for a group's editor Card, keyed by {@link PaletteColor} so a
 * zone reads `k({ color }).outline`. `!` forces it over the Card's default
 * neutral outline; full literals for Tailwind's scanner.
 */
const outline: Record<PaletteColor, string> = {
	zinc: '!outline-zinc-600',
	red: '!outline-red-600',
	amber: '!outline-amber-600',
	green: '!outline-green-600',
	blue: '!outline-blue-600',
	rose: '!outline-rose-600',
	violet: '!outline-violet-600',
	sky: '!outline-sky-600',
	orange: '!outline-orange-600',
}

export const k = defineKata({
	// The group row's cells align their band vertically; no bottom rule: the
	// colored Badge alone sets the tier off from the column headers.
	base: 'align-middle',
	slots: {
		// A group band's cell content: the Badge row above the colored rule, stacked so
		// the rule spans the cell's content width (inset by the header's cell padding,
		// so it lines up with the column titles and leaves a gap between groups).
		content: [flex.col, dan.gap.scale.sm],
		// A group's 2px underline rule: a rounded bar spanning the band content width,
		// under the Badge. Every group draws it, in the color of the group (see
		// {@link bandColor}), or in the neutral fill when the group has no color.
		// Forced colors remove the fill, so the rule paints the `shape`.
		rule: {
			base: ['h-0.5', rounded.full, forced.shape],
			color: { ...bandColor, neutral: bandNeutral },
		},
		band: {
			slots: {
				// A group band's row: the colored Badge, then the bare chevron toggle when
				// collapsible, then the `+N` count. `min-w-0` lets the Badge label truncate
				// within the band rather than overrun.
				row: [flex.inline, dan.gap.scale.xs, 'min-w-0'],
			},
		},
		// The "+N" hidden-count shown on a collapsed band, beside the expand toggle.
		count: [text.muted, 'tabular-nums'],
		// The outline color for the editor Card of a group, in its color (see
		// {@link outline}). A colorless group keeps the neutral outline of the Card.
		outline: { color: { ...outline, neutral: '' } },
		manager: {
			// Column-manager group editor: the vertical stack of the "New group" button,
			// the group zones, and the column rows.
			base: managerStack,
			slots: {
				// The list of the group zones, with the gap of the stack.
				groups: managerStack,
				zone: {
					// Zone shell: a column stack inside the zone's Card, which a column can be
					// dropped into. The Card draws the outline, and a colored group tints it
					// (`outline`). The zone has no drop-over style. The gap is the space
					// between the header row and the first column row, and it also caps the hit
					// areas (`TouchTarget`) of the header row.
					base: [flex.col, dan.gap.scale.xs, dan.gap.touch.y.xs],
					slots: {
						// A group zone's header row: the reorder handle, the name Input, the color
						// Menu, and the remove button, on one row.
						header: [flex.row, dan.gap.scale.sm],
						// The name Input grows to fill the header row. The color Menu keeps its
						// natural width.
						name: 'grow',
						// The list of the column rows. The rows have no gap, so the hit areas
						// (`TouchTarget`) of the buttons of two adjacent rows must not grow past
						// their rows.
						rows: 'touch-gap-y-0',
						// Empty-zone hint shown when a group has no columns yet.
						empty: [text.muted],
					},
				},
				row: {
					// One column row: the drag grip, the visibility checkbox + label, and the
					// pin menu, in a line. An editor with no grips has the move menu before
					// the pin menu. The row keeps the height of an icon button with and
					// without one, and takes the coarse floor.
					base: [flex.row, dan.gap.scale.sm, dan.size.button.row, touch.pitchRow],
					slots: {
						// The move menu of an editor with no grips. Its hit area stops at the pin
						// menu beside it.
						menu: dan.gap.touch.x.sm,
						// The checkbox Control grows to fill the row, up to its right edge or
						// to the menus.
						control: 'grow',
						// The dragged row's overlay clone: an opaque, rounded, shadowed surface so it
						// reads as lifted above the dialog while it tracks the pointer. The source row
						// is transparent, so under forced colors the clone draws the mark of a lift.
						overlay: [bg.surface, rounded.md, 'shadow-lg', ...forced.lift.inset.held],
						// Drag grip: a grab-cursor handle, muted at rest, tinting on hover/focus.
						// It fills the height of its row, so a finger hits it anywhere there.
						grip: [flex.inline, 'shrink-0 self-stretch', focus.ring, ...grab.grip],
					},
				},
			},
		},
	},
	defaults: { color: 'neutral' },
})
