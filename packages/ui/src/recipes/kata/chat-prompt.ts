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
		// The drop target around the Control. While files are dragged over it, the
		// frame of the field takes the neutral step of a drop target, as the zone
		// of FileUpload does: the ring of the hover of the frame, and the tint
		// fill. The frame of the field is the one that holds the textarea or the
		// editor, so a control in `actions` or `toolbar` keeps its own frame.
		// Forced colors remove the fill, so there the outline of the frame takes
		// `Highlight`.
		drop: [
			...mode(
				[
					'data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:ring-zinc-600',
					'data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:bg-zinc-950/5',
				],
				[
					'dark:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:ring-zinc-400',
					'dark:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:bg-white/10',
				],
			),
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:outline-solid',
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:outline-2',
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:-outline-offset-2',
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:outline-[Highlight]',
		],
	},
})
