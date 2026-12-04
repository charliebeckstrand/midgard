import { defineMessages, useIntl } from 'ui/primitives/intl'
import {
	AppearanceLanguageField,
	AppearanceSettings,
	AppearanceSidebarField,
} from 'ui/providers/appearance'
import { DirectionListbox } from './direction.tsx'
import { RailModeField } from './rail-mode-field.tsx'

const messages = defineMessages({
	sidebar: {
		id: 'docs.settings.sidebar',
		defaultMessage: 'Sidebar',
		description: 'The label of the tab of the settings that holds the settings of the sidebar.',
	},
	variant: {
		id: 'docs.settings.sidebarVariant',
		defaultMessage: 'Variant',
		description:
			'The label of the setting in the Sidebar tab of the settings that chooses how the sidebar shows on a wide screen: locked or offcanvas.',
	},
})

/**
 * The settings of the docs: the pickers of `AppearanceSettings` with the
 * direction and the language, and a "Sidebar" tab. The tab holds the variant of
 * the inline sidebar, then the navigation of the index rail. The variant shows
 * only while the sidebar is inline, so on a narrow screen the tab holds only the
 * navigation.
 */
export function DocsSettings() {
	const intl = useIntl()

	const tabs = [
		{
			label: intl.formatMessage(messages.sidebar),
			children: (
				<>
					<AppearanceSidebarField label={intl.formatMessage(messages.variant)} />
					<RailModeField />
				</>
			),
		},
	]

	return (
		<AppearanceSettings tabs={tabs}>
			<DirectionListbox />
			<AppearanceLanguageField />
		</AppearanceSettings>
	)
}
