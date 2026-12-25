/**
 * Control group: surface vocabulary. `default` paints a solid surface,
 * `glass` is transparent + blurred for nested-in-overlay contexts. The
 * `outline` variant has no fill; the ring of the frame is its border.
 *
 * The white fill covers the surface around the field, so it drops the focus
 * color of that surface (`--focus-ink`), such as the white of a solid Alert.
 * The dark fill shows the surface, so it keeps that color.
 *
 * Layer: kumi · Group: control · Concern: surface
 */

import { mode } from '../../../core/recipe'
import { omote } from '../../kiso'

const { glass } = omote

export const surface = {
	default: mode(
		['bg-white', '[--focus-ink:initial]', 'has-[>:disabled]:before:bg-zinc-950/5'],
		['dark:bg-white/5', 'dark:[--focus-ink:inherit]', 'dark:before:hidden'],
	),
	glass,
} as const
