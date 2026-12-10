/**
 * Input kata: the unit of `<Input>`, which extends the input group. The frame
 * sets `affixed` and `clearButton` from its affixes.
 */
import type { VariantProps } from '../../core/recipe'
import { defineKata } from '../../core/recipe'
import { input } from '../kumi/control'

export { scale } from '../kumi/control'

/** Hides a part while the field is empty. The frame is `group/control`, and the field is its direct child. */
const hiddenWhileEmpty = 'group-has-[>input:placeholder-shown]/control:hidden'

export const k = defineKata({
	extends: input,
	slots: {
		/**
		 * The clear button of `clearable`. It hides while the field is empty, so
		 * the server paints it for a value that the browser restores too.
		 */
		clear: hiddenWhileEmpty,
		/**
		 * `only`: a suffix that holds only the clear button hides with the
		 * button, so an empty field has no suffix and no padding of one.
		 * `first`: the clear button comes before one control of the caller.
		 * While the button hides, that control is alone, so it keeps the touch
		 * gap that the suffix removes for two controls.
		 */
		suffix: {
			clearButton: {
				none: [],
				only: hiddenWhileEmpty,
				first:
					'group-has-[>input:placeholder-shown]/control:has-[>:first-child+:last-child]:[--touch-target-gap-x:inherit]',
			},
		},
	},
	defaults: { clearButton: 'none' },
})

/**
 * Recipe variant props for {@link Input}: the styling axes its kata exposes, for consumers composing custom slots.
 * The frame sets `affixed` and `clearButton` from its affixes, so they are not props.
 */
export type InputVariants = Omit<VariantProps<typeof k>, 'variant' | 'affixed' | 'clearButton'> & {
	/** The surface of the control: `default` fills it, `outline` draws a border with no fill, `soft` fills it with a translucent wash and no border, and `bare` draws neither. @defaultValue 'default' */
	variant?: VariantProps<typeof k>['variant']
	/**
	 * The width of the control. `fill` takes the width of the container.
	 * `auto` takes the width of the value or the placeholder, and grows with
	 * the value, where the layout does not give a width: in a flex row, or in
	 * a box that fits its content. A block, a stretched flex item, and a grid
	 * cell give their width, so there the control fills.
	 * @defaultValue 'fill'
	 */
	width?: VariantProps<typeof k>['width']
}
