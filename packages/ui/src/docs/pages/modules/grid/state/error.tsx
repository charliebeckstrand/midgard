import { useEffect, useState } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Grid } from 'ui/modules/grid'
import { columns, people } from '../data.tsx'

type Load = 'failed' | 'loading' | 'done'

export default function ErrorState() {
	const [load, setLoad] = useState<Load>('failed')

	// The mock request of Retry answers after a second.
	useEffect(() => {
		if (load !== 'loading') return

		const timer = setTimeout(() => setLoad('done'), 1000)

		return () => clearTimeout(timer)
	}, [load])

	// A node in `error` gives the cause and a way out, which the default alert of
	// `error={true}` cannot. The error shows in place of the rows.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={columns}
			rows={load === 'done' ? people : []}
			getKey={(row) => row.id}
			loading={load === 'loading'}
			error={
				load === 'failed' && (
					<Alert
						severity="error"
						variant="soft"
						title="Couldn't load people"
						description="The server did not answer."
						actions={
							<Button size="sm" onClick={() => setLoad('loading')}>
								Retry
							</Button>
						}
						className="w-full"
					/>
				)
			}
		/>
	)
}
