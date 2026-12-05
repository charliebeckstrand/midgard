import { defineKata } from '../../core/recipe'
import { dan, hannou, iro } from '../kiso'
import { list } from '../kumi/control'

export { scale } from '../kumi/control'

const { text } = iro

export const k = defineKata(
	{
		extends: list,
		slots: {
			/** The text input of the combobox. */
			field: ['block', 'truncate'],
			/**
			 * The default chevron in the suffix. The end padding of the slot gives the
			 * chevron a press area from its end to the edge of the frame. A `::before`
			 * at its start gives the same width over the end of the input, so a press
			 * on either side of the chevron toggles the menu. The box fills the height
			 * of the slot, so the area fills the height of the frame. The `::before`
			 * is positioned, so it paints above the input and takes the press.
			 */
			toggle: [
				'relative flex items-center self-stretch',
				'before:absolute before:inset-y-0 before:end-full',
				dan.space.affix.toggle,
			],
			// Inner listbox: spaces its options and collapses when empty. `peer`
			// drives the sibling `empty` slot below. A listbox whose options come
			// from `VirtualOptions` is never `:empty`: the primitive keeps a wrapper
			// mounted at zero items, because its scroll-ancestor walk needs the ref.
			// The wrapper stamps `data-empty` instead (`primitives/virtual`),
			// so each slot reads it beside the plain `:empty` rule.
			// It holds the cursor mark of its options, and an option goes under the
			// other options while its mark travels (`hannou.active`).
			list: [
				'peer',
				'isolate',
				'space-y-0.5',
				'empty:hidden',
				'has-[[data-slot=virtual-options][data-empty]]:hidden',
			],
			// Sibling empty-state message: shown when the listbox peer holds no options.
			// Its text takes the step of the panel, as the text of an option does.
			empty: [
				'hidden',
				'peer-empty:block',
				'peer-has-[[data-slot=virtual-options][data-empty]]:block',
				'p-2',
				dan.text.body,
				text.muted,
			],
		},
	},
	{
		/**
		 * The field while a composite waits on its options, as AddressInput does
		 * during a fetch. It is `hannou.busy`: the pulse, with a standing dim in its
		 * place for a reader who asked for less motion.
		 */
		busy: hannou.busy,
	},
)
