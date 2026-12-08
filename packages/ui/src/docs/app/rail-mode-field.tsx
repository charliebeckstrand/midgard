import { Field, Label } from 'ui/fieldset'
import { defineMessages, useIntl } from 'ui/primitives/intl'
import { useStoredChoice } from '../../hooks/use-stored-choice.ts'
import { ChoiceListbox } from '../../providers/appearance/choice-listbox.tsx'
import type { RailMode } from './index-rail/mode.ts'
import { RAIL_CHOICE } from './index-rail/mode.ts'

const messages = defineMessages({
	label: {
		id: 'docs.railMode.label',
		defaultMessage: 'Navigation',
		description:
			'The label of the setting in the Sidebar tab of the settings that chooses how the index rail at the side of the docs sidebar shows.',
	},
	rail: {
		id: 'docs.railMode.rail',
		defaultMessage: 'Rail',
		description:
			'The option of the Navigation setting in the Sidebar tab of the settings that shows the index rail without the icons of the sections: the line of the letters of the pages of each section.',
	},
	'rail-icons': {
		id: 'docs.railMode.railIcons',
		defaultMessage: 'Rail with icons',
		description:
			'The option of the Navigation setting in the Sidebar tab of the settings that shows the whole index rail: the icon of each section and the letters of its pages.',
	},
	icons: {
		id: 'docs.railMode.icons',
		defaultMessage: 'Icons only',
		description:
			'The option of the Navigation setting in the Sidebar tab of the settings that shows only the icon of each section on the index rail.',
	},
	none: {
		id: 'docs.railMode.none',
		defaultMessage: 'None',
		description:
			'The option of the Navigation setting in the Sidebar tab of the settings that shows no index rail.',
	},
})

/**
 * The picker of the index rail in the settings: the rail, the rail with the
 * icons of the sections, the icons only, or no rail. The choice is stored (`RAIL_CHOICE`), so a
 * reload and each other tab show it.
 */
export function RailModeField() {
	const intl = useIntl()

	const [mode, setMode] = useStoredChoice(RAIL_CHOICE)

	const options = RAIL_CHOICE.values.map((value: RailMode) => ({
		value,
		label: intl.formatMessage(messages[value]),
	}))

	return (
		<Field>
			<Label>{intl.formatMessage(messages.label)}</Label>
			<ChoiceListbox options={options} value={mode} onValueChange={setMode} />
		</Field>
	)
}
