// No 'use client': the server half of the appearance (the stored choices and
// `appearanceRootClasses`) takes these lists as plain values.

import { FOCUS_HUES, type FocusHue, type FocusTone } from '../../core/focus/root.ts'
import { defineMessages, intlMessages } from '../../primitives/intl/intl-messages.ts'
import type { MessageDescriptor } from '../../primitives/intl/types.ts'
import type { MarkMotion } from '../../primitives/mark/mark-springs.ts'

const modeMessages = defineMessages({
	light: {
		id: 'ui.settings.theme.light',
		defaultMessage: 'Light',
		description: 'A theme with dark text on a light background.',
	},
	dark: {
		id: 'ui.settings.theme.dark',
		defaultMessage: 'Dark',
		description: 'A theme with light text on a dark background.',
	},
	reduced: {
		id: 'ui.settings.motion.reduced',
		defaultMessage: 'Reduced',
		description: 'A motion setting that removes most animation.',
	},
	locked: {
		id: 'ui.settings.sidebar.locked',
		defaultMessage: 'Locked',
		description: 'A sidebar setting that keeps the sidebar on the screen.',
	},
	offcanvas: {
		id: 'ui.settings.sidebar.offcanvas',
		defaultMessage: 'Offcanvas',
		description:
			'A sidebar setting that hides the sidebar at the edge until the pointer comes near.',
	},
	glass: {
		id: 'ui.settings.surfaces.glass',
		defaultMessage: 'Glass',
		description:
			'A surfaces setting that paints dialogs, sheets, and drawers as translucent glass.',
	},
	markDefault: {
		id: 'ui.settings.mark.motion.default',
		defaultMessage: 'Default',
		description:
			'A Mark animate setting: the mark of the active item, such as the current tab, travels to the next item with a stretch.',
	},
	markReduced: {
		id: 'ui.settings.mark.motion.reduced',
		defaultMessage: 'Reduced',
		description:
			'A Mark animate setting: the mark of the active item glides to the next item with no stretch.',
	},
	markNone: {
		id: 'ui.settings.mark.motion.none',
		defaultMessage: 'None',
		description:
			'A Mark animate setting: the mark of the active item moves to the next item at once, with no animation.',
	},
	focusDefault: {
		id: 'ui.settings.mark.focus.default',
		defaultMessage: 'Default',
		description: 'A Focus setting: the focus ring of the app, blue unless the app sets another.',
	},
	focusHalo: {
		id: 'ui.settings.mark.focus.halo',
		defaultMessage: 'Halo',
		description: 'A Focus setting: the color of the focus ring turns through the spectrum.',
	},
	focusRed: {
		id: 'ui.settings.mark.focus.red',
		defaultMessage: 'Red',
		description: 'A Focus setting: the focus ring is red.',
	},
	focusOrange: {
		id: 'ui.settings.mark.focus.orange',
		defaultMessage: 'Orange',
		description: 'A Focus setting: the focus ring is orange.',
	},
	focusEmerald: {
		id: 'ui.settings.mark.focus.emerald',
		defaultMessage: 'Emerald',
		description: 'A Focus setting: the focus ring is emerald.',
	},
	focusTeal: {
		id: 'ui.settings.mark.focus.teal',
		defaultMessage: 'Teal',
		description: 'A Focus setting: the focus ring is teal.',
	},
	focusCyan: {
		id: 'ui.settings.mark.focus.cyan',
		defaultMessage: 'Cyan',
		description: 'A Focus setting: the focus ring is cyan.',
	},
	focusSky: {
		id: 'ui.settings.mark.focus.sky',
		defaultMessage: 'Sky',
		description: 'A Focus setting: the focus ring is sky.',
	},
	focusBlue: {
		id: 'ui.settings.mark.focus.blue',
		defaultMessage: 'Blue',
		description: 'A Focus setting: the focus ring is blue.',
	},
	focusIndigo: {
		id: 'ui.settings.mark.focus.indigo',
		defaultMessage: 'Indigo',
		description: 'A Focus setting: the focus ring is indigo.',
	},
	focusViolet: {
		id: 'ui.settings.mark.focus.violet',
		defaultMessage: 'Violet',
		description: 'A Focus setting: the focus ring is violet.',
	},
	focusPurple: {
		id: 'ui.settings.mark.focus.purple',
		defaultMessage: 'Purple',
		description: 'A Focus setting: the focus ring is purple.',
	},
	focusFuchsia: {
		id: 'ui.settings.mark.focus.fuchsia',
		defaultMessage: 'Fuchsia',
		description: 'A Focus setting: the focus ring is fuchsia.',
	},
	focusPink: {
		id: 'ui.settings.mark.focus.pink',
		defaultMessage: 'Pink',
		description: 'A Focus setting: the focus ring is pink.',
	},
	focusRose: {
		id: 'ui.settings.mark.focus.rose',
		defaultMessage: 'Rose',
		description: 'A Focus setting: the focus ring is rose.',
	},
	solid: {
		id: 'ui.settings.surfaces.solid',
		defaultMessage: 'Solid',
		description: 'A surfaces setting that paints dialogs, sheets, and drawers with a flat fill.',
	},
})

/** Color theme preference an `<AppearanceProvider>` holds: a fixed theme, or `'system'` to follow the OS. */
export type ThemeMode = 'light' | 'dark' | 'system'

/**
 * The theme modes, for a theme picker. Each mode has a `message` that names the mode
 * in the language of the reader.
 */
export const themeModes: { message: MessageDescriptor; value: ThemeMode }[] = [
	{ message: modeMessages.light, value: 'light' },
	{ message: modeMessages.dark, value: 'dark' },
	{ message: intlMessages.system, value: 'system' },
]

/**
 * Motion preference an `<AppearanceProvider>` holds: `'system'` follows the
 * platform `prefers-reduced-motion` setting, and `'reduced'` reduces motion on
 * each platform.
 */
export type MotionMode = 'system' | 'reduced'

/**
 * The motion modes, for a motion picker. Each mode has a `message` that names the
 * mode in the language of the reader.
 */
export const motionModes: { message: MessageDescriptor; value: MotionMode }[] = [
	{ message: intlMessages.system, value: 'system' },
	{ message: modeMessages.reduced, value: 'reduced' },
]

/**
 * Sidebar preference an `<AppearanceProvider>` holds: `'locked'` keeps the
 * sidebar of a `SidebarLayout` inline while the layout is inline, and `'offcanvas'` hides it
 * at the start edge, where a pointer that comes near the edge opens it.
 */
export type SidebarMode = 'locked' | 'offcanvas'

/**
 * The sidebar modes, for a sidebar picker. Each mode has a `message` that names
 * the mode in the language of the reader.
 */
export const sidebarModes: { message: MessageDescriptor; value: SidebarMode }[] = [
	{ message: modeMessages.locked, value: 'locked' },
	{ message: modeMessages.offcanvas, value: 'offcanvas' },
]

/**
 * Surfaces preference an `<AppearanceProvider>` holds: `'solid'` (the
 * default) paints each Dialog, Drawer, and Sheet panel flat, and `'glass'`
 * paints it as glass. A Popover, a Menu, a Tooltip, and a field do not follow
 * it.
 */
export type SurfaceMode = 'glass' | 'solid'

/**
 * The surface modes, for a surfaces picker. Each mode has a `message` that
 * names the mode in the language of the reader.
 */
export const surfaceModes: { message: MessageDescriptor; value: SurfaceMode }[] = [
	{ message: modeMessages.glass, value: 'glass' },
	{ message: modeMessages.solid, value: 'solid' },
]

/**
 * Mark motion preference an `<AppearanceProvider>` holds: how the mark of the
 * active item of a group, such as the current tab, moves to the next item.
 * `'default'` travels with a stretch and dips on a press, `'reduced'` glides
 * with no stretch and no dip, and `'none'` moves the mark at once. Under
 * reduced motion, the mark moves at once with each choice.
 */
export type MarkMotionMode = MarkMotion

/**
 * The Mark motion modes, for a Mark motion picker. Each mode has a `message`
 * that names the mode in the language of the reader.
 */
export const markMotionModes: { message: MessageDescriptor; value: MarkMotionMode }[] = [
	{ message: modeMessages.markDefault, value: 'default' },
	{ message: modeMessages.markReduced, value: 'reduced' },
	{ message: modeMessages.markNone, value: 'none' },
]

/** The Mark motion modes from the most motion to the least. */
const MARK_MOTION_ORDER: readonly MarkMotionMode[] = ['default', 'reduced', 'none']

/**
 * The Mark motion of `choice` held to `limit`: the mode with less motion of the two.
 *
 * @param choice - The choice of the reader.
 * @param limit - The most motion of the app.
 *
 * @internal
 */
export function holdMarkMotion(choice: MarkMotionMode, limit: MarkMotionMode): MarkMotionMode {
	return MARK_MOTION_ORDER.indexOf(choice) < MARK_MOTION_ORDER.indexOf(limit) ? limit : choice
}

/**
 * Focus preference an `<AppearanceProvider>` holds: the look of the focus
 * ring. `'default'` takes the look that the app gives (`mark.focus`), the
 * blue ring unless the app sets another. `'halo'` turns the color of the ring
 * through the spectrum. A hue paints the ring in that hue. Each hue keeps 3:1
 * against the page, as the blue ring does.
 */
export type FocusMode = FocusTone

/** The name of each hue of the focus ring. */
const hueMessages: Record<FocusHue, MessageDescriptor> = {
	red: modeMessages.focusRed,
	orange: modeMessages.focusOrange,
	emerald: modeMessages.focusEmerald,
	teal: modeMessages.focusTeal,
	cyan: modeMessages.focusCyan,
	sky: modeMessages.focusSky,
	blue: modeMessages.focusBlue,
	indigo: modeMessages.focusIndigo,
	violet: modeMessages.focusViolet,
	purple: modeMessages.focusPurple,
	fuchsia: modeMessages.focusFuchsia,
	pink: modeMessages.focusPink,
	rose: modeMessages.focusRose,
}

/**
 * The Focus modes, for a Focus picker. Each mode has a `message` that names
 * the mode in the language of the reader.
 */
export const focusModes: { message: MessageDescriptor; value: FocusMode }[] = [
	{ message: modeMessages.focusDefault, value: 'default' },
	{ message: modeMessages.focusHalo, value: 'halo' },
	...FOCUS_HUES.map((hue) => ({ message: hueMessages[hue], value: hue })),
]
