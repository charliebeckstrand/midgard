/**
 * The hues that a reader can give to the focus ring (the Focus setting of
 * `AppearanceProvider`). Each hue meets one rule, the rule of the blue ring:
 * its 600 step is at least 3:1 against each light ground of a ring, and its
 * 500 step is at least 3:1 against each dark ground (WCAG 1.4.11). The
 * hardest grounds are the wash of a row on light and the soft fill on dark.
 * Amber, yellow, lime, and green miss the rule on light, and indigo misses it
 * on dark, so they are not here. `focus-hues.test.ts` holds the rule.
 */
export const FOCUS_HUES = [
	'red',
	'orange',
	'emerald',
	'teal',
	'cyan',
	'sky',
	'blue',
	'violet',
	'purple',
	'fuchsia',
	'pink',
	'rose',
] as const

/** A hue of the focus ring. */
export type FocusHue = (typeof FOCUS_HUES)[number]

/**
 * The look of the focus ring: `'default'`, the blue ring; `'halo'`, a ring
 * whose hue turns; or a hue of {@link FOCUS_HUES}.
 */
export type FocusTone = 'default' | 'halo' | FocusHue

/**
 * The class that marks the root element when the Focus setting is `'halo'`.
 * The `focus-halo` variant reads it (`core/focus/base.ts`), and the
 * `focus-hue` utility of that plugin turns the hue of a ring under it.
 */
export const ROOT_FOCUS_HALO_CLASS = 'focus-halo'

/**
 * The class of the root element for `tone`, or `undefined` for `'default'`.
 * The server adds it before the first paint, and `AppearanceProvider` keeps it
 * in step with the stored choice.
 */
export function focusRootClass(tone: FocusTone): string | undefined {
	if (tone === 'default') return undefined

	if (tone === 'halo') return ROOT_FOCUS_HALO_CLASS

	return `focus-${tone}`
}

/** Each class of the root element for a tone of the focus ring. */
export const FOCUS_ROOT_CLASSES: readonly string[] = [
	ROOT_FOCUS_HALO_CLASS,
	...FOCUS_HUES.map((hue) => `focus-${hue}`),
]
