import { useState } from 'react'
import { Slider } from 'ui/slider'

export default function Controlled() {
	const [value, setValue] = useState(50)

	return <Slider aria-label="Volume" value={value} onValueChange={setValue} />
}
