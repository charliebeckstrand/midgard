/** The wire format a ColorPanel / ColorPicker speaks through its value props. */
export type ColorFormat = 'hex' | 'hsva'

/** Red / green / blue, each `0-255`. */
export type Rgb = { r: number; g: number; b: number }

/** {@link Rgb} plus an alpha channel `0-1`. */
export type Rgba = Rgb & { a: number }

/** Hue `0-360`, saturation / value `0-100`. */
export type Hsv = { h: number; s: number; v: number }

/** {@link Hsv} plus an alpha channel `0-1`. The picker's internal source of truth. */
export type Hsva = Hsv & { a: number }

/** Hex wire contract: a `#rrggbb(aa)` string in and out. The default `format`. */
type ColorHexValueProps = {
	/**
	 * The wire format of the value props: a hex string, or an HSVA object.
	 * @defaultValue 'hex'
	 */
	format?: 'hex'
	/**
	 * Controlled color. `undefined` leaves the control uncontrolled; `null` keeps
	 * it controlled with no color. The control then paints black and checks no
	 * swatch (CONVENTIONS §7.3).
	 */
	value?: string | null
	/** Initial color when uncontrolled and not form-bound. */
	defaultValue?: string
	/** Fires when the color changes, with the new color in the `format`. */
	onValueChange?: (value: string) => void
}

/** HSVA wire contract: the structured object in and out. */
type ColorHsvaValueProps = {
	format: 'hsva'
	/**
	 * Controlled color. `undefined` leaves the control uncontrolled; `null` keeps
	 * it controlled with no color. The control then paints black and checks no
	 * swatch (CONVENTIONS §7.3).
	 */
	value?: Hsva | null
	/** Initial color when uncontrolled. */
	defaultValue?: Hsva
	/** Fires when the color changes, with the new color in the `format`. */
	onValueChange?: (value: Hsva) => void
}

/**
 * Format-discriminated value props shared by `<ColorPanel>` and `<ColorPicker>`.
 *
 * @internal
 */
export type ColorValueProps = ColorHexValueProps | ColorHsvaValueProps
