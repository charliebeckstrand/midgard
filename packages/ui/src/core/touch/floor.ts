/**
 * The values that the touch utilities share with `TouchTarget`.
 */

/**
 * The coarse floor of `TouchTarget` in pixels, at the default root font size.
 * A layout that counts in pixels, such as a virtual list, reads it.
 */
export const FLOOR_PX = 44

/** The coarse floor of `TouchTarget`, which takes the same value. */
export const FLOOR = `${FLOOR_PX / 16}rem`

/** The media query of a coarse pointer, as the `pointer-coarse` variant writes it. */
export const COARSE = '@media (pointer: coarse)'
