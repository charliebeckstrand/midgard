import { useState } from 'react'
import { Grid } from 'ui/modules/grid'
import { columns, manyPeople } from '../data.tsx'

export default function ClientInfiniteScroll() {
	const [count, setCount] = useState(20)

	// Each row is in memory. The grid shows a slice of the rows that grows as
	// the scroll nears its end, and `hasMore` stops it at the last row. The columns
	// do not sort, because a sort would order only that slice.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={columns}
			rows={manyPeople.slice(0, count)}
			getKey={(row) => row.id}
			infiniteScroll={{
				onLoadMore: () => setCount((prev) => Math.min(prev + 20, manyPeople.length)),
				hasMore: count < manyPeople.length,
			}}
			maxHeight="320px"
		/>
	)
}
