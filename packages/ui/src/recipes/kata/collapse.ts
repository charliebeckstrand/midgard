import { defineKata } from '../../core/recipe'
import { dan, hannou, iro, ji, narabi, sen, ugoki } from '../kiso'

const { cursor, disabled, fg } = hannou
const { text } = iro
const { size } = ji
const { flex } = narabi
const { focus } = sen
const { collapse, css } = ugoki

export const k = defineKata(
	{
		base: 'group/collapse',
		slots: {
			// The panel adds nothing to the intrinsic width of the collapse, as the
			// accordion panel does. A host that fits its content thus keeps one width
			// while the panel opens and closes, and the text of the panel wraps at that
			// width. A block host sets the width itself, so there nothing changes.
			// The panel is a block formatting context, so the margin of its first
			// child stays in the height that moves (`ugoki.collapse`).
			panel: ['contain-inline-size', 'flow-root'],
			trigger: [
				flex.inline,
				dan.gap.scale.sm,
				size.md,
				text.muted,
				fg.hover,
				// The open color reads the `aria-expanded` of the trigger itself. Thus an open
				// outer Collapse does not give its color to the trigger of a nested Collapse.
				...fg.expanded,
				// The indicator reads the `aria-expanded` of the trigger through this group. A
				// button cannot hold a button, so an open outer Collapse does not turn the
				// indicator of a nested trigger.
				'group/collapse-trigger',
				focus.ring,
				...disabled.base,
				...cursor,
			],
			// The chevron of the trigger, as the accordion draws it. While the panel is
			// open, the chevron points up. Its rotation takes the tempo of the panel motion.
			indicator: [
				'shrink-0',
				css.transform,
				css.collapse,
				'group-aria-expanded/collapse-trigger:rotate-180',
			],
		},
	},
	{
		// The panel has no clip of its own. Its motion clips it only while its height
		// moves, and `animate={false}` has no motion, so it has no clip.
		motion: collapse,
	},
)
