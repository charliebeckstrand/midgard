'use client'

import { useComposedRefs } from 'motion/react'
import type { CSSProperties, ComponentProps, ReactNode } from 'react'
import { useRef } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import { ControlActions } from '../../primitives/control/control-actions'
import { ControlFrame } from '../../primitives/control/control-frame'
import { useHeadlessSlots } from '../../primitives/headless/use-headless-slots'
import type { TextareaVariants, scale } from '../../recipes/kata/textarea'
import { k } from '../../recipes/kata/textarea'
import { hasContent } from '../../utilities/children'
import type { ControlVariant } from '../control/context'
import { useInputControl } from '../input/use-input-control'
import { TextareaGrip } from './textarea-grip'

/** Props for {@link Textarea}: density `size`, `variant`, `autoResize`, an `actions` slot, an `invalid` override, and the remaining `<textarea>` surface. */
export type TextareaProps = Omit<TextareaVariants, 'size' | 'variant'> & {
	/**
	 * The density step. Omit it to take the step of the nearest density scope.
	 * A step makes the textarea a density scope.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * The surface of the control: `default` fills it, `outline` draws a border
	 * with no fill, `soft` fills it with a translucent wash and no border, and
	 * `bare` draws neither ({@link ControlVariant}). When the
	 * prop is unset, the textarea takes the variant of the enclosing Control.
	 * Without one, it takes the glass surface in a GlassProvider. A `bare`
	 * field has no inset, so a field of one row is one line of text.
	 * @defaultValue `'default'`, or the variant of the enclosing Control.
	 */
	variant?: ControlVariant
	/**
	 * Grows and shrinks the field with its content. `rows` sets the minimum
	 * height, and a `max-height` class sets the maximum height. CSS sizes the
	 * field (`field-sizing: content`). A browser without the property keeps the
	 * `rows` height and scrolls. Under `<HeadlessProvider>`, the CSS of the
	 * consumer sizes the field.
	 * @defaultValue false
	 */
	autoResize?: boolean
	/**
	 * Control slot rendered as a right-justified row below the field; its
	 * presence pins `resize: none`. `null` and `false` count as absent. A press
	 * on a button in the row, or on the empty part of the row, does not move
	 * the focus, and the button still gets the click. Under `<HeadlessProvider>`, there is no row, so a press
	 * moves the focus as usual.
	 */
	actions?: ReactNode
	/**
	 * Forces the invalid state. When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * Ids of the elements that name the textarea, merged after the label of
	 * the enclosing Field. An `aria-labelledby` hides the native label, so the
	 * Field label joins it. In the name, it wins over `aria-label`.
	 */
	'aria-labelledby'?: string
	/** Controlled value. `undefined` leaves the textarea uncontrolled; `null` keeps it controlled with no current value (CONVENTIONS §7.3). */
	value?: ComponentProps<'textarea'>['value'] | null
	/**
	 * Fires on each edit with the text of the field. It is the value-first
	 * counterpart to `onChange`, and it fires after it.
	 */
	onValueChange?: (value: string) => void
	/**
	 * The visible height in lines. With `autoResize`, it is the minimum height.
	 * @defaultValue 3
	 */
	rows?: ComponentProps<'textarea'>['rows']
} & Omit<ComponentProps<'textarea'>, 'size' | 'value' | 'rows'>

/**
 * A text field for many lines. It can grow with its content (`autoResize`) and
 * show `actions`. Resolves variant and binding from enclosing `<Form>`,
 * `<Control>`, and `<GlassProvider>` contexts, and takes the step of the
 * nearest density scope. Under headless context, the textarea and its actions
 * render bare, with no frame and no classes.
 *
 * @remarks Shares the control setup of Input through {@link useInputControl},
 * including the §7.3 value contract that `useInputValue` owns. `defaultValue`
 * reaches the element only while the textarea is uncontrolled, so a bound
 * textarea ignores it.
 * With `autoResize`, the textarea takes the height of its content through
 * `field-sizing: content`, so the server paints the final height. A minimum
 * height gives back the `rows` lines that the property ignores. A browser
 * without the property keeps the `rows` height, and the field scrolls (the
 * enhanced tier, CONVENTIONS §11.3). With `actions`, the frame stacks the field
 * above a right-justified actions row.
 * The actions row is a {@link ControlActions}: a press on a button in the
 * row, or on the empty part of the row, does not move the focus. Thus a press
 * does not show the focus ring of the frame, and it does not take the focus
 * from the field.
 * With `resize`, a touch device gets a grip of its own on the edge that the
 * drag moves, because Safari on iOS and iPadOS draws no native grip.
 * A set `size` opens a density scope. The actions row gets the affix size, one
 * step below the textarea, as the Input affixes do.
 * `invalid` forces the validation state on or off. When omitted, the state
 * comes from the bound field and an enclosing Control, as on Input.
 */
export function Textarea({
	className,
	variant,
	size,
	resize,
	autoResize = false,
	actions,
	id,
	autoComplete,
	disabled,
	required,
	readOnly,
	invalid,
	name,
	value,
	defaultValue,
	onChange,
	onValueChange,
	onBlur,
	rows = 3,
	ref,
	'aria-labelledby': ariaLabelledby,
	'aria-describedby': ariaDescribedBy,
	...props
}: TextareaProps) {
	const field = useInputControl<HTMLTextAreaElement>({
		id,
		name,
		autoComplete,
		disabled,
		required,
		readOnly,
		invalid,
		variant,
		value,
		defaultValue,
		onChange,
		onValueChange,
		onBlur,
		'aria-labelledby': ariaLabelledby,
		'aria-describedby': ariaDescribedBy,
	})

	const fieldRef = useRef<HTMLTextAreaElement>(null)

	const composedRef = useComposedRefs(fieldRef, ref)

	// An empty slot renders no row.
	const hasActions = hasContent(actions)

	const axis = hasActions ? 'none' : (resize ?? 'none')

	const slots = useHeadlessSlots(k, {
		variant: field.variant,
		resize: axis,
		actions: hasActions,
		autoResize,
	})

	const textarea = (
		<textarea
			data-slot="textarea"
			ref={composedRef}
			rows={rows}
			{...props}
			style={
				autoResize ? ({ '--ui-textarea-rows': rows, ...props.style } as CSSProperties) : props.style
			}
			// The bound field state comes after the rest props (§3.9). Thus a stray
			// `aria-invalid` or `id` cannot change the state of a bound field.
			{...field.attrs}
			className={cn(slots.field, className)}
		/>
	)

	return (
		<ControlFrame density={size} className={cn(slots.base)}>
			{textarea}
			{axis !== 'none' && <TextareaGrip field={fieldRef} axis={axis} className={cn(slots.grip)} />}
			{hasActions && (
				<ControlActions data-slot="textarea-actions" className={cn(slots.actions)}>
					{actions}
				</ControlActions>
			)}
		</ControlFrame>
	)
}
