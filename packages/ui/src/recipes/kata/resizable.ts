import { defineKata } from '../../core/recipe'
import { hannou, narabi, sen } from '../kiso'

const { flex } = narabi

// The root slot is the group. The `orientation` of the handle is the orientation
// of the group, which is the axis that the handle resizes.
export const k = defineKata({
	base: ['flex h-full w-full overflow-hidden'],
	orientation: { horizontal: 'flex-row', vertical: 'flex-col' },
	slots: {
		panel: 'relative overflow-hidden',
		/**
		 * The handle, and the grip that it draws as its `::after`, so the states of
		 * the grip are the states of the handle. The handle drags along the axis of
		 * the group, so it keeps the pan of the other axis (`hannou.drag`).
		 */
		handle: {
			base: ['relative', flex.row, 'shrink-0 justify-center', 'outline-none', sen.grip],
			orientation: {
				horizontal: ['px-2 cursor-col-resize', ...hannou.drag.horizontal, 'after:h-6 after:w-0.5'],
				vertical: ['py-2 cursor-row-resize', ...hannou.drag.vertical, 'after:w-6 after:h-0.5'],
			},
		},
	},
	defaults: { orientation: 'horizontal' },
})
