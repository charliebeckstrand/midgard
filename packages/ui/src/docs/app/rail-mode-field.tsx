import { Field, Label } from 'ui/fieldset'
import { defineMessages, useIntl } from 'ui/primitives/intl'
import { useStoredChoice } from '../../hooks/use-stored-choice.ts'
import { ChoiceListbox } from '../../providers/appearance/choice-listbox.tsx'
import { RAIL_CHOICE, type RailMode } from './index-rail/mode.ts'

const messages = defineMessages({
	label: {
		id: 'docs.railMode.label',
		defaultMessage: 'Sidebar navigation',
		description:
			'The label of the setting that chooses how the index rail at the side of the docs sidebar shows.',
	},
	rail: {
		id: 'docs.railMode.rail',
		defaultMessage: 'Rail',
		description:
			'The option of the sidebar navigation setting that shows the whole index rail: the icon of each section and the letters of its pages.',
	},
	icons: {
		id: 'docs.railMode.icons',
		defaultMessage: 'Icons',
		description:
			'The option of the sidebar navigation setting that shows only the icon of each section on the index rail.',
	},
	none: {
		id: 'docs.railMode.none',
		defaultMessage: 'None',
		description: 'The option of the sidebar navigation setting that shows no index rail.',
	},
})

/**
 * The picker of the index rail in the settings: the whole rail, the icons of
 * the sections only, or no rail. The choice is stored (`RAIL_CHOICE`), so a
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
