import { useRef, useState } from 'react'
import { Grid } from 'ui/modules/grid'
import type { Person } from '../data.tsx'
import { manyPeople, serverColumns } from '../data.tsx'

// The mock server answers a request for the next page after a short time, or it
// fails.
const fetchPage = (offset: number, fails: boolean) =>
	new Promise<Person[]>((resolve, reject) =>
		setTimeout(() => {
			if (fails) reject(new Error('The server did not answer.'))
			else resolve(manyPeople.slice(offset, offset + 20))
		}, 500),
	)

export default function LoadError() {
	const [rows, setRows] = useState(() => manyPeople.slice(0, 3))

	const [loadingMore, setLoadingMore] = useState(false)

	const [failed, setFailed] = useState(false)

	// The rows do not fill the grid, so it asks for the next page at mount. The
	// mock server fails that first request, and the grid then waits for Retry.
	const requested = useRef(false)

	const loadMore = async () => {
		setLoadingMore(true)

		try {
			const fails = !requested.current

			requested.current = true

			const page = await fetchPage(rows.length, fails)

			setRows((prev) => [...prev, ...page])

			setFailed(false)
		} catch {
			setFailed(true)
		} finally {
			setLoadingMore(false)
		}
	}

	// The loaded rows stay, and the Retry button of the error row calls `onLoadMore`.
	// The error stays while the request runs, so the button shows its spinner.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={serverColumns}
			rows={rows}
			getKey={(row) => row.id}
			infiniteScroll={{
				onLoadMore: loadMore,
				rowCount: manyPeople.length,
				loadingMore,
				loadingIndicator: true,
				error: failed,
			}}
			maxHeight="320px"
		/>
	)
}
