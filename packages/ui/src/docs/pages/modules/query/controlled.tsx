import { useState } from 'react'
import { QueryBuilder } from 'ui/modules/query'
import { fields, seed } from './data.ts'

export default function Controlled() {
	const [value, setValue] = useState(seed)

	return <QueryBuilder fields={fields} value={value} onValueChange={setValue} />
}
