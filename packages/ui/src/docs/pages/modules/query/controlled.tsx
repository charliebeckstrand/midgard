import { useState } from 'react'
import { QueryBuilder } from 'ui/modules/query'
import { fields, seed } from './data.ts'

export default function Controlled() {
	const [query, setQuery] = useState(seed)

	return <QueryBuilder fields={fields} value={query} onValueChange={setQuery} />
}
