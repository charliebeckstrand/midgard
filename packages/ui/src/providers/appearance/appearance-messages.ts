import { defineMessages } from '../../primitives/intl/intl-messages'

/**
 * The messages of the settings dialog: its title and the label of each picker.
 *
 * @internal
 */
export const appearanceMessages = defineMessages({
	settings: {
		id: 'ui.settings.title',
		defaultMessage: 'Settings',
		description: 'The title of the settings dialog, and the name of the button that opens it.',
	},
	appearance: {
		id: 'ui.settings.appearance',
		defaultMessage: 'Appearance',
		description: 'The label of the picker for the light or dark theme.',
	},
	density: {
		id: 'ui.settings.density',
		defaultMessage: 'Density',
		description: 'The label of the picker for the spacing of the interface.',
	},
	motion: {
		id: 'ui.settings.motion',
		defaultMessage: 'Motion',
		description: 'The label of the picker for animation.',
	},
	direction: {
		id: 'ui.settings.direction',
		defaultMessage: 'Direction',
		description: 'The label of the picker that lays out the app left to right or right to left.',
	},
	ltr: {
		id: 'ui.settings.direction.ltr',
		defaultMessage: 'Left to right',
		description: 'The option of the direction picker that lays out the app left to right.',
	},
	rtl: {
		id: 'ui.settings.direction.rtl',
		defaultMessage: 'Right to left',
		description: 'The option of the direction picker that lays out the app right to left.',
	},
	sidebar: {
		id: 'ui.settings.sidebar',
		defaultMessage: 'Sidebar',
		description: 'The label of the picker for the behavior of the sidebar.',
	},
	surfaces: {
		id: 'ui.settings.surfaces',
		defaultMessage: 'Surfaces',
		description:
			'The label of the picker for the glass or solid fill of dialogs, sheets, and drawers.',
	},
	mark: {
		id: 'ui.settings.mark',
		defaultMessage: 'Mark',
		description:
			'The label of the tab of the settings dialog that holds the settings of the mark of the active item, such as the current tab.',
	},
	markMotion: {
		id: 'ui.settings.mark.motion',
		defaultMessage: 'Animate',
		description:
			'The label of the picker for how the mark of the active item, such as the current tab, moves to the next item.',
	},
	focus: {
		id: 'ui.settings.mark.focus',
		defaultMessage: 'Focus',
		description:
			'The label of the picker for the look of the focus ring: the default color, a ring whose color turns, or a color.',
	},
	interface: {
		id: 'ui.settings.interface',
		defaultMessage: 'UI',
		description:
			'The label of the tab of the settings dialog that holds the appearance pickers, beside the tabs of the app.',
	},
	language: {
		id: 'ui.settings.language',
		defaultMessage: 'Language',
		description: 'The label of the picker for the language and the formats of the interface.',
	},
})
