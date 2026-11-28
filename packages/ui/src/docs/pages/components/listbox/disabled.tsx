import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { teamName, teams } from './teams.ts'

export default function Disabled() {
	return (
		<Field>
			<Label>Notify teams</Label>
			<Listbox multiple disabled defaultValue={['design', 'support']} displayValue={teamName}>
				{teams.map((team) => (
					<ListboxOption key={team.id} value={team.id}>
						<ListboxLabel>{team.label}</ListboxLabel>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
