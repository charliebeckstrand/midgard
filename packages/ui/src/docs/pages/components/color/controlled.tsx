import { useState } from 'react'
import { ColorPicker } from 'ui/color'
import { Field, Label } from 'ui/fieldset'

export default function Controlled() {
	const [value, setValue] = useState('#8b5cf6')

	return (
		<Field>
			<Label>Accent color</Label>
			<ColorPicker value={value} onValueChange={setValue} />
		</Field>
	)
}
