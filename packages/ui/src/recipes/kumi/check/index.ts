/**
 * The check group: the shared structure of `<Checkbox>` and `<Radio>`. The
 * `base` slot is the visible box or circle, with the standard hover and
 * disabled treatment. The `input` slot is the native input over it, so the
 * keyboard, the focus, and the form semantics stay on the native element.
 * The `color` axis sets the accent of a checked control in the standard and
 * the extended hues, and each unit adds its own `zinc`.
 *
 * Switch, Rating, SignaturePad, and Tree read the `hidden`, `validation`, and
 * `rest` fragments.
 */

import { defineGroup, mode } from '../../../core/recipe'
import { dan, hannou, narabi, sen } from '../../kiso'

const { cursor, disabled } = hannou
const { flex } = narabi
const { focus, forced } = sen

/** Visually hidden native input overlaying the custom check surface. */
export const hidden = ['absolute inset-0', 'opacity-0', ...cursor, forced.control]

/**
 * Validation ring of a Switch and a SignaturePad, keyed off the `data-*` state
 * of the control inside: red / amber / green, each in the shade of its series
 * slot (`zu.palette.series`). The control sits inside the surface, so the
 * track / pad `has` the attribute. Literal class strings; Tailwind's scanner
 * extracts them statically.
 *
 * Forced colors remove the ring, so an invalid control takes the outline of
 * `forced.invalid` there.
 */
export const validation = [
	'has-[[data-invalid],[data-warning],[data-valid]]:ring-2',
	...mode('has-[[data-invalid]]:ring-red-600', 'dark:has-[[data-invalid]]:ring-red-500'),
	'has-[[data-warning]]:ring-amber-600',
	'has-[[data-valid]]:ring-green-600',
	forced.invalid.within,
]

/**
 * The resting box: the fill and the border of an unchecked control. The border
 * is the only mark of an unchecked control, so it keeps a 3:1 contrast against
 * the page in each mode (WCAG 1.4.11). The check box of a Tree row takes it too.
 */
export const rest = mode(
	['bg-white', 'border border-zinc-950/50'],
	['dark:bg-white/5', 'dark:border-white/35'],
)

/**
 * Validation border of the box / circle: red / amber / green, each in the shade
 * of its series slot. It replaces the resting border, as the validation ring of
 * a framed control (`kasane.layers`) replaces its base ring, so the control
 * shows one edge. The state sets `--check-border`, so the checked border and the
 * disc of a Radio, which covers the circle, take the color too.
 *
 * Forced colors give each border one color, so an invalid control takes the
 * outline of `forced.invalid` there.
 */
export const validationBorder = [
	'has-[[data-invalid],[data-warning],[data-valid]]:border-(--check-border)',
	...mode(
		'has-[[data-invalid]]:[--check-border:var(--color-red-600)]',
		'dark:has-[[data-invalid]]:[--check-border:var(--color-red-500)]',
	),
	'has-[[data-warning]]:[--check-border:var(--color-amber-600)]',
	'has-[[data-valid]]:[--check-border:var(--color-green-600)]',
	forced.invalid.within,
]

/**
 * Custom check surface (the visible box / circle): the resting box, its hover
 * border, and its validation border.
 *
 * The neutral hover border skips a checked control and an indeterminate
 * checkbox. It has a higher specificity than the checked border of the kata, so
 * it would otherwise replace the accent border on hover. The kata gives a
 * checked control its own hover. The indeterminate guard reads
 * `data-indeterminate`, as the kata does. Only a client effect sets the DOM
 * property, so the server HTML has only the attribute. A radio has no such
 * attribute, though it matches `:indeterminate` when no radio of its group is
 * checked. The hover border also skips a read-only control, because a press
 * does not change it. A Checkbox sets `aria-readonly`, and a Radio sets
 * `data-readonly`. The hover border also skips a control that has
 * `aria-disabled`: a control that must stay focusable while it is unavailable
 * sets only that attribute. It also skips a validation state, so the
 * validation border keeps its color on hover.
 */
const surface = [
	...rest,
	...mode(
		'not-has-[:disabled,[aria-disabled=true],:checked,[data-indeterminate],[aria-readonly=true],[data-readonly],[data-invalid],[data-warning],[data-valid]]:hover:border-zinc-950/70 not-has-[:disabled,[aria-disabled=true],:checked,[data-indeterminate],[aria-readonly=true],[data-readonly],[data-invalid],[data-warning],[data-valid]]:group-has-[[data-slot=label]:hover]/field:border-zinc-950/70',
		'dark:not-has-[:disabled,[aria-disabled=true],:checked,[data-indeterminate],[aria-readonly=true],[data-readonly],[data-invalid],[data-warning],[data-valid]]:hover:border-white/50 dark:not-has-[:disabled,[aria-disabled=true],:checked,[data-indeterminate],[aria-readonly=true],[data-readonly],[data-invalid],[data-warning],[data-valid]]:group-has-[[data-slot=label]:hover]/field:border-white/50',
	),
	disabled.host,
	...validationBorder,
]

/**
 * Layout shell: position, inline-flex centering, focus outline, cursor, and
 * touch action. `touch-manipulation` stops the iOS double-tap wait on a
 * Checkbox or a Radio without a field, as on Button. The toggle field sets it
 * on the whole row.
 */
const shell = [
	'relative',
	flex.inline,
	'justify-center',
	focus.outline,
	...cursor,
	'touch-manipulation',
]

/**
 * Checked-state accent colors shared by the checkbox and radio kata: each
 * injects the foreground mark, fill, and border into `--check-mark` /
 * `--check-bg` / `--check-border` for one accent. The group gives the standard
 * hues and the extended hues (`extendedColors`). A checked control marks a
 * state as a graphic, so each hue fills with the shade of its series slot
 * (`zu.palette.series`) and draws a white mark. The zinc accent diverges per
 * component (checkbox uses a neutral fill, radio a high-contrast one). Each kata
 * adds its own zinc. Literal class strings; Tailwind's scanner extracts them
 * statically.
 */
const color = {
	red: mode(
		'[--check-mark:var(--color-white)] [--check-bg:var(--color-red-600)] [--check-border:var(--color-red-800)]/90',
		'dark:[--check-bg:var(--color-red-500)]',
	),
	amber:
		'[--check-mark:var(--color-white)] [--check-bg:var(--color-amber-600)] [--check-border:var(--color-amber-800)]/90',
	green:
		'[--check-mark:var(--color-white)] [--check-bg:var(--color-green-600)] [--check-border:var(--color-green-800)]/90',
	blue: mode(
		'[--check-mark:var(--color-white)] [--check-bg:var(--color-blue-600)] [--check-border:var(--color-blue-800)]/90',
		'dark:[--check-bg:var(--color-blue-500)]',
	),
	rose: mode(
		'[--check-mark:var(--color-white)] [--check-bg:var(--color-rose-600)] [--check-border:var(--color-rose-800)]/90',
		'dark:[--check-bg:var(--color-rose-500)]',
	),
	violet: mode(
		'[--check-mark:var(--color-white)] [--check-bg:var(--color-violet-600)] [--check-border:var(--color-violet-800)]/90',
		'dark:[--check-bg:var(--color-violet-500)]',
	),
	sky: '[--check-mark:var(--color-white)] [--check-bg:var(--color-sky-600)] [--check-border:var(--color-sky-800)]/90',
	orange:
		'[--check-mark:var(--color-white)] [--check-bg:var(--color-orange-600)] [--check-border:var(--color-orange-800)]/90',
} as const

export const check = defineGroup({
	/**
	 * The layout shell and the surface of the box or the circle. The box takes
	 * the step of the nearest density scope.
	 */
	base: [...shell, ...surface, dan.size.check.box],
	color,
	slots: {
		/** Visually-hidden native `<input>` overlaying the custom check surface. */
		input: hidden,
	},
	defaults: { color: 'zinc' },
})
