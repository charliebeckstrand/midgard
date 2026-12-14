import type { VariantProps } from '../../core/recipe'
import { defineKata } from '../../core/recipe'
import { dan, hannou, kokkaku, sen } from '../kiso'
import { framed, multiline } from '../kumi/control'

export { scale } from '../kumi/control'

const { textarea } = kokkaku

export const k = defineKata(
	{
		extends: multiline,
		slots: {
			field: {
				/**
				 * Where the primary pointer is coarse, the grip slot replaces the native
				 * grip. Safari on iOS and iPadOS draws no native grip.
				 *
				 * With `auto`, the field takes the height of its content in CSS, so the
				 * server paints the final height. `field-sizing` ignores `rows`, so the
				 * minimum height gives the height of `rows` lines: the floor holds the
				 * first line and its inset, and each other line adds `1lh`. A `bare`
				 * field has no floor and no inset, so its first line is `1lh`. A
				 * browser without `field-sizing` ignores the property, so the field
				 * keeps the minimum height and scrolls.
				 */
				resize: {
					none: 'resize-none',
					vertical: 'resize-y pointer-coarse:resize-none',
					horizontal: 'resize-x pointer-coarse:resize-none',
					auto: [
						'resize-none field-sizing-content',
						'min-h-[calc(var(--ui-textarea-floor,1lh)+(var(--ui-textarea-rows)-1)*1lh)]',
					],
				},
				/** The floor of the minimum height of `resize="auto"`: the height of an Input. */
				variant: framed(dan.size.textarea.floor),
				/**
				 * The frame with actions is a column, and the field fills it
				 * (`flex-1`). A basis of 0 would hide the height of the field, so the
				 * basis is the height, which `resize="auto"` sets.
				 */
				actions: { true: 'basis-auto', false: [] },
			},
			/**
			 * The touch grip: a bar on the edge that the drag moves, the bottom edge
			 * for `vertical` and the end edge for `horizontal`. It shows only where
			 * the primary pointer is coarse. The bar has the ink of a resize grip.
			 * The grip drags along one axis, so it keeps the pan of the other axis
			 * (`hannou.drag`).
			 */
			grip: {
				base: [
					'absolute hidden pointer-coarse:block select-none',
					"after:absolute after:content-['']",
					...sen.grip,
				],
				resize: {
					none: [],
					vertical: [
						'inset-x-0 bottom-0 mx-auto h-4 w-12 cursor-ns-resize',
						...hannou.drag.vertical,
						'after:inset-x-2 after:bottom-1.5 after:h-[3px]',
					],
					horizontal: [
						'inset-y-0 end-0 my-auto h-12 w-4 cursor-ew-resize',
						...hannou.drag.horizontal,
						'after:inset-y-2 after:end-1.5 after:w-[3px]',
					],
					auto: [],
				},
			},
		},
		defaults: { resize: 'none' },
	},
	{ skeleton: textarea },
)

/** Recipe variant props for {@link Textarea}: the `resize` and `variant` axes of its kata, for consumers composing custom slots. */
export type TextareaVariants = Omit<VariantProps<typeof k>, 'resize' | 'variant' | 'actions'> & {
	/**
	 * How the field takes its size. `vertical` and `horizontal` give the axis
	 * on which the reader can resize the field. Where the primary pointer is
	 * coarse, a touch grip on the bottom edge or the end edge replaces the
	 * native grip. `auto` grows and shrinks the field with its content: `rows`
	 * sets the minimum height, and a `max-height` class sets the maximum height.
	 * CSS sizes the field (`field-sizing: content`). A browser without the
	 * property keeps the `rows` height and scrolls. Under `<HeadlessProvider>`,
	 * the CSS of the consumer sizes the field. `none` keeps the size fixed.
	 * @defaultValue 'none'
	 */
	resize?: VariantProps<typeof k>['resize']
	/** The surface of the control: `default` fills it, `outline` draws a border with no fill, `soft` fills it with a translucent wash and no border, and `bare` draws neither. @defaultValue 'default' */
	variant?: VariantProps<typeof k>['variant']
}
