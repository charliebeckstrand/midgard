import { Field, Label } from 'ui/fieldset'
import { Rating } from 'ui/rating'

export default function Disabled() {
	return (
		<Field>
			<Label as="span">Rate this dish</Label>
			<Rating disabled defaultValue={3} />
		</Field>
	)
}
