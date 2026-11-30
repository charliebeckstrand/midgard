import { useState } from 'react'
import { Rating } from 'ui/rating'

export default function Controlled() {
	const [value, setValue] = useState<number | null>(3)

	return <Rating aria-label="Your rating" value={value} onValueChange={setValue} />
}
