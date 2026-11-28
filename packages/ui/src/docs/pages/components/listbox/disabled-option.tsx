import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { teamName, teams } from './teams.ts'

export default function DisabledOption() {
	return (
		<Field>
			<Label>Notify teams</Label>
			<Listbox multiple placeholder="Select teams" displayValue={teamName}>
				{teams.map((team) => (
					<ListboxOption key={team.id} value={team.id} disabled={team.id === 'sales'}>
						<ListboxLabel>{team.label}</ListboxLabel>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
