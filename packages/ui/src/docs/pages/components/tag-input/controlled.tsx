import { useState } from 'react'
import { TagInput } from 'ui/tag-input'
import { topics } from '../../../data/topics.ts'

export default function Controlled() {
	const [value, setValue] = useState([topics.research, topics.writing])

	return <TagInput aria-label="Skills" value={value} onValueChange={setValue} />
}
