import { useState } from 'react'
import { SearchInput } from 'ui/search-input'

export default function Controlled() {
	const [value, setValue] = useState('')

	return (
		<SearchInput
			aria-label="Search projects"
			placeholder="Search projects"
			value={value}
			onValueChange={setValue}
		/>
	)
}
