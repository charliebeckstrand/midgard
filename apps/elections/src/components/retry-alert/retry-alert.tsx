import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { DateTime } from 'ui/date-time'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'

/** A read that failed, and the way to read again. */
export type ReadError = {
	onRetry: () => void
	/** A read again is in flight. */
	retrying: boolean
}

/** Props for {@link RetryAlert}. */
export type RetryAlertProps = {
	error: ReadError
} & (
	| { description: string }
	/** The source update of a race, or null for an overview of several races. */
	| { refresh: { updated: string; zone: string } | null }
)

/**
 * A failed read, with Retry at the end of its row. The alert fills the width of
 * its place. A failed refresh leaves the results in view, and only a failed first
 * read has no data.
 */
export function RetryAlert(props: RetryAlertProps) {
	const { error } = props

	const first = 'description' in props

	return (
		<Alert severity={first ? 'error' : 'warning'} icon={false} className="w-full">
			<Flex justify="between" gap="md">
				{first ? (
					<span className="min-w-0 text-sm">{props.description}</span>
				) : (
					<RefreshText refresh={props.refresh} />
				)}

				<Button
					variant="soft"
					color={first ? 'red' : 'amber'}
					loading={error.retrying}
					onClick={error.onRetry}
				>
					Retry
				</Button>
			</Flex>
		</Alert>
	)
}

/** What the results in view are after a failed refresh. */
function RefreshText({ refresh }: { refresh: { updated: string; zone: string } | null }) {
	return (
		<Stack gap="xs" className="min-w-0 text-sm">
			<strong className="font-semibold">Couldn’t refresh results.</strong>
			{refresh === null ? (
				<span>Showing the last available results.</span>
			) : (
				<span>
					Showing results from{' '}
					<DateTime
						value={refresh.updated}
						format={{
							month: 'short',
							day: 'numeric',
							hour: 'numeric',
							minute: '2-digit',
							timeZoneName: 'short',
							timeZone: refresh.zone,
						}}
					/>
					.
				</span>
			)}
		</Stack>
	)
}
