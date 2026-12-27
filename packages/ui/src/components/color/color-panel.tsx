'use client'

import type { ComponentProps, Dispatch, SetStateAction } from 'react'
import { useCallback, useMemo } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
import { useFormValue } from '../../primitives/form/use-form-value'
import type { scale } from '../../recipes/kata/color-panel'
import { k } from '../../recipes/kata/color-panel'
import { Box } from '../../structure/box'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { ColorArea } from './color-area'
import { ColorChannelInputs } from './color-channel-inputs'
import { DEFAULT_SWATCHES } from './color-constants'
import { ColorHexInput } from './color-hex-input'
import { ColorSlider } from './color-slider'
import { ColorSwatches } from './color-swatches'
import { hsvaToCss } from './color-utilities'
import type { ColorPanelContextValue } from './context'
import { ColorPanelContext } from './context'
import type { ColorValueProps, Hsva } from './types'
import type { ColorState } from './use-color-state'
import { useColorState } from './use-color-state'

type ColorPanelBaseProps = {
	/**
	 * Enables the alpha channel: adds the alpha slider and emits `#rrggbbaa` / an `a < 1`.
	 *
	 * @defaultValue false
	 */
	alpha?: boolean
	/**
	 * Preset swatches as hex colors, or `false` to hide them. The default is a
	 * built-in palette.
	 *
	 * @remarks
	 * Each swatch is `#rgb`, `#rgba`, `#rrggbb`, or `#rrggbbaa`. A swatch in another
	 * CSS color format paints its chip, but the chip sets no color and is never
	 * checked. In development, the panel warns of each such swatch. The chip of
	 * the current color draws a check mark, so its state does not show by its hue
	 * only. The name of each chip is a coarse name of its color and its hex
	 * code, such as "Red, #EF4444".
	 *
	 * @defaultValue {@link DEFAULT_SWATCHES}
	 */
	swatches?: readonly string[] | false
	/**
	 * The density step. Omit it to take the step of the nearest density scope.
	 * A step makes the panel a density scope.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * Disables the controls of the panel and hides the eyedropper. The root
	 * sets `data-disabled`.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Shows the color and takes no change. The area, the sliders, the inputs,
	 * and the swatches keep the focus, so a reader can read each value. A drag,
	 * a key, an entry, or a press of a swatch does not change the color, and
	 * `onValueChange` does not fire. The panel hides the eyedropper. The area,
	 * the sliders, and the swatch group set `aria-readonly`, the inputs are
	 * `readonly`, and the root sets `data-readonly`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
}

/** An updater that refuses each write, for a locked panel. @internal */
const refuseHsva: Dispatch<SetStateAction<Hsva>> = () => {}

/** The native props of the root `<div>`. The value props own `defaultValue`. */
type ColorPanelNativeProps = Omit<ComponentProps<'div'>, 'defaultValue' | 'children'>

/**
 * Props for {@link ColorPanel}: the native props of its root `<div>`, the
 * Form binding, presentation and lock options, and format-discriminated value
 * props.
 */
export type ColorPanelProps = ColorPanelNativeProps &
	ColorPanelBaseProps &
	ColorValueProps & {
		/**
		 * Binds the color to the enclosing Form field of this name (CONVENTIONS
		 * §7.2). Seed `Form.defaultValues` in the panel's own `format`. A bound
		 * panel ignores `defaultValue`. While the field is empty, the panel paints
		 * black, and no swatch is checked. The panel puts no value in a native form.
		 * The root is the control of the field. An error of the field marks it `aria-invalid`, and a refused submit
		 * moves the focus to its first tabbable part.
		 */
		name?: string
	}

/**
 * Inline color picker: a saturation/brightness field with hue and optional
 * alpha sliders, hex and RGB channel inputs, preset swatches, and an eyedropper.
 * The eyedropper shows only where the platform has the `EyeDropper` API.
 * Holds HSVA internally so drags stay lossless. It speaks a hex string (default) or an HSVA object
 * through `value`/`onValueChange` per `format`. It takes the step of the
 * nearest density scope, and an explicit `size` opens a scope on the panel.
 * Controlled or uncontrolled, or bound to an enclosing Form field by `name`.
 * Resolves `disabled` and `readOnly` from an enclosing `<Control>` or
 * `<Field>`, a disabled `Fieldset`, and a locked `Form`, as `useControlProps`
 * does. An explicit prop wins over the Control.
 *
 * The root is a `role="group"`. In a `Field`, it takes the id of the Field,
 * the Label names it ahead of an `aria-labelledby`, and the description and
 * the error describe it ahead of an `aria-describedby`.
 *
 * @see {@link ColorPicker} for the popover variant.
 */
export function ColorPanel({
	name: nameProp,
	value,
	defaultValue,
	format = 'hex',
	onValueChange,
	alpha = false,
	disabled,
	readOnly,
	id,
	'aria-labelledby': ariaLabelledby,
	'aria-describedby': ariaDescribedby,
	...props
}: ColorPanelProps) {
	const name = useControlName(nameProp)

	// The format discriminant keeps callers' value/onValueChange paired; the
	// handler widens to both wire shapes.
	const report = onValueChange as unknown as ((value: string | Hsva) => void) | undefined

	// The §7.2 binding sits above the color state, as in ColorPicker: the binding
	// owns the value and the seed, and `useColorState` keeps the HSVA. An
	// emission comes back as `value`, which the echo guard of the state skips.
	const bound = useFormValue<string | Hsva>(name, {
		value,
		defaultValue,
		// The panel always holds a color, so the cleared `null` of §7.3 never
		// reaches the consumer.
		onValueChange: report && ((next) => next != null && report(next)),
	})

	const control = useControlProps({
		id,
		disabled,
		readOnly,
		invalid: bound.invalid,
		// The root is a group, so the Field names and describes it, and a screen
		// reader reads the name, the error, and the invalid state when the focus
		// enters a part. A `<label for>` does not name a group, so the Label of
		// the Field names it through `aria-labelledby`, ahead of the consumer ids.
		labelable: false,
		'aria-labelledby': ariaLabelledby,
		'aria-describedby': ariaDescribedby,
	})

	// The root is the control of the field. It registers its id under `name`, so
	// a refused submit focuses its first tabbable part.
	const scope = useControlScope(name, control.id)

	const { setValue, setTouched } = bound

	const locked = control.disabled === true || control.readOnly === true

	// A write is the interaction point of the field, as a pick is on Calendar: it
	// marks the field touched (no-op outside a Form), so a touched rule runs. A
	// locked panel refuses the write. The view also gives its parts a setter that
	// writes nothing, but a part can hold the setter of the unlocked panel. The
	// eyedropper holds it while the system picker is open.
	const write = useCallback(
		(next: string | Hsva) => {
			if (locked) return

			setValue(next)
			setTouched()
		},
		[locked, setValue, setTouched],
	)

	// The color state is always controlled, so an empty value goes in as `null`
	// and paints black.
	const { hsva, empty, setHsva } = useColorState({
		value: bound.value ?? null,
		format,
		alpha,
		onValueChange: write,
	})

	return (
		<ColorPanelView
			hsva={hsva}
			empty={empty}
			setHsva={setHsva}
			alpha={alpha}
			disabled={control.disabled === true}
			readOnly={control.readOnly === true}
			{...props}
			role="group"
			id={scope.id}
			aria-labelledby={control['aria-labelledby']}
			aria-describedby={control['aria-describedby']}
			{...control.validation}
		/>
	)
}

/**
 * The body of a {@link ColorPanel}, over a color state that the caller owns. A
 * `ColorPicker` gives it the HSVA of the picker, so the picker and the panel
 * share one color. Thus a hue that hex drops stays after the popover unmounts
 * the panel, and the picker serializes the color one time, at its own edge.
 * The caller gives the resolved `disabled` and `readOnly`, and the view reads
 * no Control. A disabled or read-only view refuses each write.
 *
 * @internal
 */
export function ColorPanelView({
	hsva,
	empty,
	setHsva,
	alpha = false,
	swatches = DEFAULT_SWATCHES,
	size,
	disabled = false,
	readOnly = false,
	className,
	...props
}: ColorPanelNativeProps & ColorPanelBaseProps & ColorState) {
	// One rule covers each write path of the parts: a locked panel gives them a
	// setter that writes nothing.
	const locked = disabled || readOnly

	const context = useMemo<ColorPanelContextValue>(
		() => ({ hsva, empty, setHsva: locked ? refuseHsva : setHsva, alpha, disabled, readOnly }),
		[hsva, empty, setHsva, locked, alpha, disabled, readOnly],
	)

	const previewColor = hsvaToCss(hsva, alpha)

	return (
		<ColorPanelContext value={context}>
			<Box
				{...props}
				data-slot="color-panel"
				data-disabled={dataAttr(disabled)}
				data-readonly={dataAttr(readOnly)}
				density={size}
				className={cn(k().base, className)}
			>
				<ColorArea />

				<div className={k().sliders}>
					<ColorSlider channel="hue" />
					{alpha && <ColorSlider channel="alpha" />}
				</div>

				<div className={k().preview.row}>
					<span
						data-slot="color-preview"
						className={cn(k().preview.base, alpha && k().checkerboard)}
					>
						<span className={k().preview.fill} style={{ backgroundColor: previewColor }} />
					</span>

					<div className="min-w-0 flex-1">
						<ColorHexInput />
					</div>
				</div>

				<ColorChannelInputs />

				{swatches && swatches.length > 0 && <ColorSwatches swatches={swatches} />}
			</Box>
		</ColorPanelContext>
	)
}
