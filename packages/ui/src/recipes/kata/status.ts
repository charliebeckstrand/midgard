/**
 * Status kata: the semantic surface for `<StatusDot>`, now a thin skin over
 * `<Swatch shape="circle">`. Maps each `status` to its `zu.marker` currentColor
 * shade (the graphical-mark ramp, ≥3:1 on the page surface) and carries the
 * `pulse` animation. The dot geometry and the `solid` / `outline` fill come
 * from Swatch.
 */
import type { Color } from '../../core/recipe'
import { defineKata } from '../../core/recipe'
import { ugoki, zu } from '../kiso'
import type { SwatchVariants } from './swatch'

const { marker } = zu
const { css } = ugoki

/** The palette color of each status. A part that shows a status with another fill reads it. */
const hue = {
	inactive: 'zinc',
	active: 'green',
	info: 'blue',
	warning: 'amber',
	error: 'red',
} as const satisfies Record<string, Color>

export const k = defineKata(
	{
		base: '',
		/** The pulse animation, applied when `pulse` is set. */
		pulse: { true: css.pulse, false: '' },
	},
	{
		/** Each status's `zu.marker` currentColor shade, fed to Swatch's `color`. */
		color: {
			inactive: marker[hue.inactive],
			active: marker[hue.active],
			info: marker[hue.info],
			warning: marker[hue.warning],
			error: marker[hue.error],
		},
		hue,
	},
)

/** Recipe variant props for {@link StatusDot}: the semantic `status`, the `solid` / `outline` fill, Swatch's `size`, and `pulse`. */
export type StatusDotVariants = {
	/**
	 * The fill treatment, forwarded to Swatch.
	 * @defaultValue 'solid'
	 */
	variant?: Exclude<SwatchVariants['variant'], 'soft' | 'dashed'>
	/**
	 * The semantic status; sets the dot's color.
	 * @defaultValue 'inactive'
	 */
	status?: keyof typeof k.color
	/**
	 * The dot size, forwarded to Swatch. Without it, the dot takes the step of
	 * the nearest density scope.
	 */
	size?: SwatchVariants['size']
	/**
	 * Pulses the dot to draw attention.
	 * @defaultValue false
	 */
	pulse?: boolean
}
