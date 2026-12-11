'use client'

import type { Ref } from 'react'
import type { ScaleStep } from '../../core/density/scale'
import { useMediaQuery } from '../../hooks/use-media-query'
import type { FloatingPlacement } from '../../primitives/floating/floating-middleware'
import type { scale } from '../../recipes/kata/color-picker'
import { PHONE_QUERY } from '../../utilities/media-query'
import type { ColorPanel } from './color-panel'
import { ColorPanelView } from './color-panel'
import { ColorPickerContent } from './color-picker-content'
import { ColorPickerTrigger } from './color-picker-trigger'
import type { ColorValueProps, Hsva } from './types'
import { useColorPickerState } from './use-color-picker-state'

type ColorPickerBaseProps = {
	/**
	 * Binds the color to the enclosing Form field of this name (CONVENTIONS
	 * §7.2). Seed `Form.defaultValues` in the picker's own `format`; the field's
	 * errors mark the control invalid. A bound picker ignores `defaultValue`.
	 * While the field is empty, the picker paints black.
	 */
	name?: string
	/**
	 * Enables the alpha channel: adds the alpha slider and emits `#rrggbbaa` / an `a < 1`.
	 *
	 * @defaultValue false
	 */
	alpha?: boolean
	/**
	 * Preset swatches as hex colors, or `false` to hide them. Passed through to the
	 * inline {@link ColorPanel}, which takes `#rgb`, `#rgba`, `#rrggbb`, and
	 * `#rrggbbaa`, and warns in development of any other swatch.
	 *
	 * @defaultValue The {@link ColorPanel} default palette.
	 */
	swatches?: readonly string[] | false
	/**
	 * The side and the alignment of the panel. A `<side>-auto` value, such as
	 * `'bottom-auto'`, aligns the panel to the edge of the trigger that is nearer
	 * to the edge of the viewport.
	 * @defaultValue 'bottom-start'
	 */
	placement?: FloatingPlacement
	/**
	 * Opens the panel as a Dialog in the middle of the screen on a phone, which
	 * is a narrow viewport with no hover. The dialog holds the same color panel,
	 * with a Close button below it. The Close button, the backdrop, or `Escape`
	 * closes it. Set `false` for a picker that must stay next to its trigger.
	 * @defaultValue true
	 * @media phone
	 */
	dialog?: boolean
	/**
	 * Controlled open state of the panel. Pair it with `onOpenChange`.
	 * @defaultValue Uncontrolled, with `defaultOpen` as the first state.
	 */
	open?: boolean
	/**
	 * Initial open state of the panel when uncontrolled.
	 * @defaultValue false
	 */
	defaultOpen?: boolean
	/**
	 * Fires when the floating panel opens or closes, whatever drove it: the trigger, an
	 * outside press, or `Escape`.
	 */
	onOpenChange?: (open: boolean) => void
	/**
	 * The density step of the trigger and the panel. Omit it to take the step
	 * of the nearest density scope. A step makes the trigger and the panel
	 * density scopes.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * Disables the picker.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Blocks the open of the panel, so the color cannot change. An explicit value
	 * wins over the `readOnly` of an enclosing Control. The trigger stays
	 * focusable and keeps its tab stop, so a keyboard or a screen reader can read
	 * the color. A press, Enter, Space, or an arrow key does not open the panel. The trigger
	 * sets `aria-readonly`. A panel that is open when `readOnly` turns on can
	 * still close. A controlled `open` still shows the panel, but the panel is
	 * read-only: its parts stay focusable and write no color.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Marks the field required, and sets `aria-required` on the trigger.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	required?: boolean
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * The name of the trigger when no Field label names it. A Label of the
	 * enclosing Field wins over it.
	 * @defaultValue `'Color'`, in the language of the reader.
	 */
	'aria-label'?: string
	/**
	 * The ref of the element that takes the focus: the trigger button. Give it as
	 * the `initialFocus` of a `DialogPanel`, or focus it on mount.
	 */
	ref?: Ref<HTMLButtonElement>
	/**
	 * The id of the trigger. It wins over the id of an enclosing `<Control>` or
	 * `<Field>`.
	 */
	id?: string
	/**
	 * Ids of the elements that describe the trigger, merged ahead of the
	 * description and error ids of the enclosing Field.
	 */
	'aria-describedby'?: string
	/**
	 * Ids of the elements that name the trigger, merged after the label of the
	 * enclosing Field. While it is set, `aria-label` does not name the trigger.
	 */
	'aria-labelledby'?: string
	className?: string
}

/** Props for {@link ColorPicker}: presentation and placement options plus format-discriminated value props. */
export type ColorPickerProps = ColorPickerBaseProps & ColorValueProps

/**
 * Popover color picker: a Control-integrated swatch trigger that opens a
 * floating {@link ColorPanel}. The trigger swatch and the panel share one HSVA,
 * which keeps its full precision and its hue after the panel closes. It speaks
 * a hex string (default) or an HSVA object per `format`. It positions via
 * Floating UI (`placement`). On a phone, the panel opens as a Dialog in the
 * middle of the screen (`dialog`). It takes the step of the nearest density scope,
 * and an explicit `size` opens a scope on the trigger and on the panel.
 * Controlled or uncontrolled. The picker puts no value in a native form, so a
 * native form reset does not change its color. The reset of a `<Form>` sets a
 * bound picker back to the default of its field.
 *
 * The trigger fills its parent, as each other control does. The parent, such
 * as a form column, sets the width.
 *
 * The trigger and the dialog stamp `data-open` while the dialog is open, and the
 * trigger stamps `data-disabled` while it is disabled.
 *
 * The trigger has `role="combobox"`, as the trigger of `DatePicker` has. Its
 * value is the hex code that it shows, so a screen reader announces the color
 * after the name. ArrowDown and ArrowUp open the panel, as on `DatePicker`. It
 * sets `aria-required` and `aria-readonly` from its props or from the
 * enclosing Control.
 *
 * @see {@link ColorPanel} for the inline variant.
 */
export function ColorPicker(props: ColorPickerProps) {
	const {
		alpha = false,
		swatches,
		open,
		defaultOpen,
		onOpenChange,
		placement = 'bottom-start',
		dialog = true,
		size,
		disabled,
		readOnly,
		'aria-label': ariaLabel,
		ref,
		className,
	} = props

	const format = props.format ?? 'hex'

	const state = useColorPickerState({
		name: props.name,
		value: props.value,
		defaultValue: props.defaultValue,
		format,
		alpha,
		// As in ColorPanel: the format discriminant erases into a widened handler.
		onValueChange: props.onValueChange as unknown as ((value: string | Hsva) => void) | undefined,
		open,
		defaultOpen,
		onOpenChange,
		placement,
		disabled,
		readOnly,
		required: props.required,
		id: props.id,
		'aria-describedby': props['aria-describedby'],
		'aria-labelledby': props['aria-labelledby'],
		invalid: props.invalid,
	})

	const phone = useMediaQuery(PHONE_QUERY)

	// `display: contents` wrapper: while open, floating-ui's modal focus manager
	// inserts a hidden return-focus span as the reference's next sibling
	// (`domReference.insertAdjacentElement('afterend', …)`). Scoping it under this
	// wrapper keeps the picker a single DOM child of its parent, so a `space-y`/
	// `gap` container doesn't shift when the popover opens. `contents` adds no box
	// of its own, so flex/grid/block layout sees straight through to the control.
	// Mirrors `DatePicker`.
	return (
		<div data-slot="color-picker" className="contents">
			<ColorPickerTrigger
				state={state}
				hsva={state.hsva}
				alpha={alpha}
				size={size}
				aria-label={ariaLabel}
				ref={ref}
				className={className}
			/>
			<ColorPickerContent
				open={state.open}
				id={state.dialogId}
				setFloating={state.setFloating}
				reference={state.getReference}
				floatingStyles={state.floatingStyles}
				getFloatingProps={state.getFloatingProps}
				context={state.context}
				size={size}
				dialog={dialog && phone}
				returnFocusRef={state.returnFocusRef}
			>
				{/* The picker owns the color, and the panel reads and writes its HSVA
				    with no wire round trip. A read-only picker writes no color, so a
				    panel that a controlled `open` shows is read-only. */}
				<ColorPanelView
					hsva={state.hsva}
					setHsva={state.setHsva}
					alpha={alpha}
					swatches={swatches}
					disabled={state.disabled}
					readOnly={state.readOnly}
				/>
			</ColorPickerContent>
		</div>
	)
}
