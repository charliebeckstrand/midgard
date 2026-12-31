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

/** A failed refresh leaves the results in view. Only a failed first read has no data. */
export function RetryAlert(props: RetryAlertProps) {
	const { error } = props
	const retry = (
		<Button loading={error.retrying} onClick={error.onRetry}>
			Retry
		</Button>
	)

	if ('description' in props) {
		return <Alert severity="error" description={props.description} actions={retry} />
	}

	const { refresh } = props

	return (
		<Alert severity="warning" icon={false} className="w-full">
			<Flex justify="between" gap="md">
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
				{retry}
			</Flex>
		</Alert>
	)
}
