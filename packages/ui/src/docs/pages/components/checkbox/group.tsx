import { Checkbox, CheckboxField, CheckboxGroup } from 'ui/checkbox'
import { Description, Label } from 'ui/fieldset'

export default function Group() {
	return (
		<CheckboxGroup aria-label="Email notifications" defaultValue={['comments', 'mentions']}>
			<CheckboxField>
				<Checkbox value="comments" />
				<Label>Comments</Label>
				<Description>Get an email when someone comments on your post.</Description>
			</CheckboxField>
			<CheckboxField>
				<Checkbox value="mentions" />
				<Label>Mentions</Label>
				<Description>Get an email when someone mentions you.</Description>
			</CheckboxField>
			<CheckboxField>
				<Checkbox value="updates" />
				<Label>Product updates</Label>
				<Description>Get an email about new features, about once a month.</Description>
			</CheckboxField>
		</CheckboxGroup>
	)
}
