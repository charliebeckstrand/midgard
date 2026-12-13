/**
 * Chat-prompt kata: the picker that a trigger character opens in the
 * composer. It is the list group of a control, as the panel of a combobox is.
 * `options` is the scroll region, `list` is the listbox, and `status` is the
 * line that says that the list loads, holds no item, or failed. `toolbar` is
 * the row above the field. `drop` is the drop target around the parts of the
 * composer.
 */
import { defineKata, mode } from '../../core/recipe'
import { dan, iro } from '../kiso'
import { list } from '../kumi/control'

const { text } = iro

export const k = defineKata({
	extends: list,
	slots: {
		// The listbox spaces its options and collapses while it holds none.
		list: ['space-y-0.5', 'empty:hidden'],
		// The text takes the step of the panel, as the text of an option does.
		status: ['p-2', dan.text.body, text.muted],
		// The row of the `toolbar` of the composer, above the field.
		toolbar: 'mb-2',
		// The drop target generates no box, so the parts keep their layout. While
		// files are dragged over it, the frame of the field takes the neutral step
		// of a drop target, as the zone of FileUpload does: the ring of the hover
		// of the frame, and the tint fill. Forced colors remove the fill, so there
		// the outline of the frame takes `Highlight`.
		drop: [
			'contents',
			...mode(
				[
					'data-drag-over:**:data-[slot=control-frame]:ring-zinc-600',
					'data-drag-over:**:data-[slot=control-frame]:bg-zinc-950/5',
				],
				[
					'dark:data-drag-over:**:data-[slot=control-frame]:ring-zinc-400',
					'dark:data-drag-over:**:data-[slot=control-frame]:bg-white/10',
				],
			),
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:outline-solid',
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:outline-2',
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:-outline-offset-2',
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:outline-[Highlight]',
		],
	},
})
