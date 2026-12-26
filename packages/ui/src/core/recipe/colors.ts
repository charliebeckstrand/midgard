/**
 * The palette color sets.
 *
 * `colors` is the **standard** palette every chromatic kata carries by
 * default. `extendedColors` is an **opt-in** set a kata offers when it writes
 * those hues in its `color` axis. Avatar, Badge, and Button read the `extended`
 * palette of iro. Checkbox and Radio read the `color` map of the `check` group.
 * The progress parts and Sparkline read the `zu.meter` shades.
 *
 * The recipe engine derives a palette's `color` axis from the keys of the
 * matrix it's handed (`engine/palette.ts`). A kata that writes the extended
 * colors therefore gains the extra values with no engine change.
 *
 * Adding a standard color: append to `colors`, then add its string to each
 * variant of `palette` and `hover` in `iro/palette.ts`, and its rows to the
 * other maps in `iro/*`. Adding an extended color: append to `extendedColors`,
 * add its strings to `extended` and `hover`, and add its entry to the `color`
 * map of the `check` group and to `zu.meter`.
 */

export const colors = ['zinc', 'red', 'amber', 'green', 'blue'] as const

/** A standard palette color, available on every chromatic component. */
export type Color = (typeof colors)[number]

/**
 * The extended palette: opt-in chromatic choices a kata surfaces by writing
 * them in its palette. Not part of the {@link Color standard set}; a
 * component offers these only when its kata declares the wider palette (e.g.
 * Badge).
 */
export const extendedColors = ['rose', 'violet', 'sky', 'orange'] as const

/** An extended palette color. @see {@link extendedColors} */
export type ExtendedColor = (typeof extendedColors)[number]

/** The full opt-in palette: every standard color plus the extended set. */
export type PaletteColor = Color | ExtendedColor
