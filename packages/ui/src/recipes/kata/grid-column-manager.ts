import { defineKata } from '../../core/recipe'
import { dan, iro, narabi, sen } from '../kiso'

const { text } = iro
const { flex } = narabi
const { divider } = sen

export const k = defineKata({
	base: [flex.col, dan.gap.scale.sm],
	slots: {
		// Leading slot for a frozen row, occupying (and aligned to) where an orderable
		// row's drag grip sits (`px-3 -ms-3 -me-3`), so the checkboxes line up across
		// the prepended, scrolling, and appended groups.
		lead: [flex.inline, 'flex-none', 'justify-center', 'px-3', '-ms-3', '-me-3'],
		// The pin control and the move control of a row: flush icon buttons, so the
		// glyphs line up with the row. Two controls side by side, or in adjacent rows,
		// are closer than the touch floor. The hit area (`TouchTarget`) thus stays on
		// the box of the button.
		pin: 'touch-gap-0',
		// Static, non-interactive glyph: the lock on a locked row (an immutable
		// freeze), or the pin indicator on a frozen
		// row when the manager has no pin handler. Muted, matching the resting tint of
		// the interactive control.
		icon: [flex.inline, 'shrink-0', text.muted],
		// Stands in for the lists when the filter matches no column in any group.
		empty: [text.muted, 'py-1'],
		footer: [flex.row, 'justify-end', dan.gap.scale.xs, 'pt-2', ...divider.top],
	},
})
