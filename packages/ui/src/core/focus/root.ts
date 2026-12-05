/** The 600 and 500 steps of a Tailwind hue, and the other steps that a focus color can take. */
type FocusStep = 300 | 400 | 500 | 600 | 700 | 800

/** The Tailwind hue and the two steps of one look of the focus ring: `light` paints on light, and `dark` on dark. */
export type FocusColors = { hue: string; light: FocusStep; dark: FocusStep }

/**
 * The colors of the `'default'` look of the focus ring, when the app gives no
 * look of its own: blue-600 on light and blue-500 on dark.
 */
export const FOCUS_DEFAULT: FocusColors = { hue: 'blue', light: 600, dark: 500 }

/**
 * The preset colors of the focus ring that a reader can pick (the Focus
 * setting of `AppearanceProvider`). Each preset takes one rule, the rule of
 * the blue ring: the light color is the first of the 600, 700, and 800 steps
 * that keeps 3:1 against each light ground of a ring, and the dark color is the
 * first of the 500, 400, and 300 steps that keeps 3:1 against each dark ground
 * (WCAG 1.4.11). Lime-600 is 2.75:1 on the wash of a row, so Lime takes 700 on
 * light. Stone-500 is 2.78:1 on the dark soft fill, so Stone takes 400 on dark.
 * `focus-hues.test.ts` holds the rule.
 */
export const FOCUS_PRESETS = {
	lime: { hue: 'lime', light: 700, dark: 500 },
	emerald: { hue: 'emerald', light: 600, dark: 500 },
	sky: { hue: 'sky', light: 600, dark: 500 },
	rose: { hue: 'rose', light: 600, dark: 500 },
	stone: { hue: 'stone', light: 600, dark: 400 },
} as const satisfies Record<string, FocusColors>

/** The name of a preset color of the focus ring. */
export type FocusPreset = keyof typeof FOCUS_PRESETS

/** Whether `value` is the name of a preset color of the focus ring. */
export function isFocusPreset(value: string): value is FocusPreset {
	return Object.hasOwn(FOCUS_PRESETS, value)
}

/**
 * A look of the focus ring that a class gives: `'default'`, the colors of
 * {@link FOCUS_DEFAULT}; `'halo'`, a ring whose hue turns; or a preset of
 * {@link FOCUS_PRESETS}.
 */
export type FocusTone = 'default' | 'halo' | FocusPreset

/**
 * The class that marks the root element when the Focus setting is `'halo'`.
 * The `focus-halo` variant reads it (`core/focus/base.ts`), and the
 * `focus-hue` utility of that plugin turns the hue of a ring under it.
 */
export const ROOT_FOCUS_HALO_CLASS = 'focus-halo'

/**
 * The class of the root element for `tone`, or `undefined` for `'default'`,
 * whose colors the root has with no class. The server adds it before the
 * first paint, and `AppearanceProvider` keeps it in step with the stored
 * choice.
 */
export function focusRootClass(tone: FocusTone): string | undefined {
	if (tone === 'default') return undefined

	return focusToneClass(tone)
}

/**
 * The class that gives an element and its contents the colors of `tone`,
 * such as the swatch of a tone in a picker. `'default'` gives the colors of
 * {@link FOCUS_DEFAULT}, also while the root has another tone.
 */
export function focusToneClass(tone: FocusTone): string {
	return tone === 'halo' ? ROOT_FOCUS_HALO_CLASS : `focus-${tone}`
}

/** Each class of the root element for a tone of the focus ring. */
export const FOCUS_ROOT_CLASSES: readonly string[] = [
	ROOT_FOCUS_HALO_CLASS,
	...Object.keys(FOCUS_PRESETS).map((preset) => `focus-${preset}`),
]
