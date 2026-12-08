import { useState } from 'react'
import type { QueryGroup } from 'ui/modules/query'
import { QueryBuilder, QueryChips } from 'ui/modules/query'
import { Stack } from 'ui/structure/stack'
import { fields, filters } from './data.ts'

export default function Chips() {
	const [query, setQuery] = useState<QueryGroup>(filters)

	// Remove a chip to remove its rule, or click AND or OR to change it. The
	// builder shows each change.
	return (
		<Stack gap="md">
			<QueryChips value={query} fields={fields} onValueChange={setQuery} />
			<QueryBuilder fields={fields} value={query} onValueChange={setQuery} />
		</Stack>
	)
}
