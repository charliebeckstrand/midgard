'use client'

import { Field, Label } from '../../components/fieldset'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import type { DirectionChoice } from '../locale/context'
import { useDirectionChoice } from '../locale/context'
import { appearanceMessages } from './appearance-messages'
import { ChoiceListbox } from './choice-listbox'

/**
 * The Direction picker of {@link AppearanceSettings}. It offers System, Left to
 * right, and Right to left, and lays out the app in the chosen direction. Give
 * it as a child of `AppearanceSettings` to enable it: the dialog does not show
 * it by default.
 *
 * System keeps the direction of the outermost `LocaleProvider`: its `dir`,
 * else the direction of its locale. That provider holds the choice, and a
 * picker under a nested provider also sets it. The choice is not stored, so a reload starts at System. A
 * nested `LocaleProvider` that sets its own locale or `dir` keeps its own
 * direction.
 *
 * @remarks The picker renders nothing outside a `LocaleProvider`.
 */
export function AppearanceDirectionField() {
	const directionChoice = useDirectionChoice()

	const intl = useIntl()

	if (!directionChoice) return null

	const options: { label: string; value: DirectionChoice }[] = [
		{ label: intl.formatMessage(intlMessages.system), value: 'system' },
		{ label: intl.formatMessage(appearanceMessages.ltr), value: 'ltr' },
		{ label: intl.formatMessage(appearanceMessages.rtl), value: 'rtl' },
	]

	return (
		<Field>
			<Label>{intl.formatMessage(appearanceMessages.direction)}</Label>
			<ChoiceListbox
				options={options}
				value={directionChoice.choice}
				onValueChange={directionChoice.setChoice}
			/>
		</Field>
	)
}
