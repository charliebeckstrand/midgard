import type { FocusPreset, FocusTone } from '../../core/focus/root.ts'
import { isFocusPreset } from '../../core/focus/root.ts'
import type { MessageDescriptor } from '../../primitives/intl/types.ts'
import type { StoredChoice } from '../../utilities/stored-choice.ts'
import { FOCUS } from './appearance-storage.ts'
import { focusModes } from './modes.ts'

/**
 * A color of the focus ring that an app gives: `'aurora'`, the name of a preset
 * (`'emerald'`, `'violet'`, `'rose'`, or `'stone'`), or a CSS color,
 * such as `'red'`, `'#e11d48'`, or `'oklch(0.6 0.2 20)'`. A preset name wins
 * over a CSS color of the same name. A CSS color paints the ring on light and
 * on dark, so the app keeps its contrast (WCAG 1.4.11).
 */
export type AppearanceFocusColor = 'aurora' | FocusPreset | (string & {})

/**
 * A preset of the Focus picker that an app gives: `'aurora'`, the name of a
 * built-in preset, or a `name` and a CSS `color`. The `name` is the label of
 * the preset and the value that the reader's choice stores. It can be the name
 * of a built-in preset.
 */
export type AppearanceFocusPreset = 'aurora' | FocusPreset | { name: string; color: string }

/**
 * The focus ring of an app: the `focus` of `AppearanceProvider`.
 */
export type AppearanceFocusOptions = {
	/**
	 * The color of the choice "Default".
	 *
	 * @defaultValue blue-600 on light and blue-500 on dark
	 */
	color?: AppearanceFocusColor
	/**
	 * The presets of the Focus picker, after "Default". With presets, the
	 * picker offers "Default" and these presets only. Without them, it offers
	 * "Default", "Aurora", and the built-in presets. Each name names one preset:
	 * a later preset with the name of an earlier one, or with the name
	 * `'default'`, does not count.
	 */
	presets?: readonly AppearanceFocusPreset[]
}

/** The look of the focus ring: a tone that a class gives, or a CSS color. */
export type FocusLook = { tone: FocusTone } | { color: string }

/** One option of the Focus picker: the value that the choice stores, its name, and its look. */
export type FocusOption = {
	value: string
	/** The name of a built-in look, in the language of the reader. */
	message?: MessageDescriptor
	/** The name that the app gives to its own preset. */
	name?: string
	look: FocusLook
}

/** The focus ring of an app, with its presets resolved. */
export type FocusScope = {
	/** The look of the choice `'default'`. */
	fallback: FocusLook
	/** The options of the Focus picker, `'default'` first. */
	options: readonly FocusOption[]
	/** The stored choice, which holds the value of one of the options. */
	choice: StoredChoice<string>
}

/** The translated name of a built-in look of the focus ring. */
function builtInMessage(value: string): MessageDescriptor | undefined {
	return focusModes.find((mode) => mode.value === value)?.message
}

/** The look of `color`, a color of the app. */
function toLook(color: AppearanceFocusColor | undefined): FocusLook {
	if (color === undefined || color === 'default') return { tone: 'default' }

	if (color === 'aurora') return { tone: 'aurora' }

	if (isFocusPreset(color)) return { tone: color }

	return { color }
}

/**
 * Resolves the `focus` of `AppearanceProvider`: the look of
 * "Default", the options of the Focus picker, and the stored choice that holds
 * one of them. Without presets, the choice is the built-in `FOCUS`, whose
 * cookie the server reads (`appearanceRootClasses`). With presets, a value
 * that is not one of the options does not count, so the choice falls back to
 * `'default'`.
 *
 * @internal
 */
export function resolveFocus(
	focus: AppearanceFocusColor | AppearanceFocusOptions | undefined,
): FocusScope {
	const { color, presets } =
		typeof focus === 'string' ? { color: focus, presets: undefined } : (focus ?? {})

	const fallback = toLook(color)

	const first: FocusOption = {
		value: 'default',
		message: builtInMessage('default'),
		look: fallback,
	}

	if (presets === undefined) {
		return {
			fallback,
			options: [
				first,
				...focusModes.slice(1).map((mode) => ({ ...mode, look: { tone: mode.value } })),
			],
			choice: FOCUS,
		}
	}

	const own = presets.map((preset): FocusOption => {
		if (typeof preset === 'string') {
			return {
				value: preset,
				message: builtInMessage(preset),
				look: toLook(preset),
			}
		}

		return { value: preset.name, name: preset.name, look: toLook(preset.color) }
	})

	// "Default" is always first, and a value names one option: a preset named
	// `'default'`, or a second preset with the name of an earlier one, does
	// not count.
	const options = [first, ...own].filter(
		(option, index, list) => list.findIndex(({ value }) => value === option.value) === index,
	)

	return {
		fallback,
		options,
		choice: {
			key: FOCUS.key,
			values: options.map((option) => option.value),
			fallback: 'default',
			renamed: FOCUS.renamed,
		},
	}
}

/** Resolves the look of `value`, a stored choice of `scope`: the look of its option, else the look of `'default'`. */
export function resolveFocusLook(scope: FocusScope, value: string): FocusLook {
	return scope.options.find((option) => option.value === value)?.look ?? scope.fallback
}
