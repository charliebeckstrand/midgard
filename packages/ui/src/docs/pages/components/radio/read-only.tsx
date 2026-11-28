import { Description, Label } from 'ui/fieldset'
import { Radio, RadioField, RadioGroup } from 'ui/radio'

export default function ReadOnly() {
	return (
		<RadioGroup aria-label="Plan" readOnly>
			<RadioField>
				<Radio name="workspace-plan" value="starter" />
				<Label>Starter</Label>
			</RadioField>
			<RadioField>
				<Radio name="workspace-plan" value="business" defaultChecked />
				<Label>Business</Label>
				<Description>An owner of the workspace can change the plan.</Description>
			</RadioField>
		</RadioGroup>
	)
}
