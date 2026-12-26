import { Alert } from 'ui/alert'
import { Button } from 'ui/button'

/** A read that failed, and the way to read again. */
export type ReadError = {
	onRetry: () => void
	/** A read again is in flight. */
	retrying: boolean
}

/** Props for {@link RetryAlert}. */
export type RetryAlertProps = {
	/** What did not load, as a sentence. */
	description: string
	error: ReadError
}

/** An alert in the Drawer that says what did not load, with a Retry button that reads it again. */
export function RetryAlert({ description, error }: RetryAlertProps) {
	return (
		<Alert
			severity="error"
			description={description}
			actions={
				<Button loading={error.retrying} onClick={error.onRetry}>
					Retry
				</Button>
			}
		/>
	)
}
