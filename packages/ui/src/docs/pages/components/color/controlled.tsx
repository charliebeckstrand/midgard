import { useState } from 'react'
import { ColorPicker } from 'ui/color'
import { Field, Label } from 'ui/fieldset'
import { Text } from 'ui/text'

export default function Controlled() {
	const [color, setColor] = useState('#8b5cf6')

	return (
		<>
			<Field>
				<Label>Accent color</Label>
				<ColorPicker value={color} onValueChange={setColor} />
			</Field>
			<Text>Value: {color}</Text>
		</>
	)
}
