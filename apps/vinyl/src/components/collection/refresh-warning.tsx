import { RotateCw } from 'lucide-react'
import type { RefObject } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'
import type { useFailedRefresh } from '../../hooks/use-failed-refresh'

/** Props for {@link RefreshWarning}. */
type RefreshWarningProps = {
	/** The lists whose last read failed. */
	failed: readonly NonNullable<ReturnType<typeof useFailedRefresh>>[]
	/** The box of the page, which takes the focus from the button. */
	page: RefObject<HTMLDivElement | null>
}

/** Tells that the page can show old records, with a button that reads them again. */
export function RefreshWarning({ failed, page }: RefreshWarningProps) {
	function retry() {
		// A successful read removes the button.
		page.current?.focus({ preventScroll: true })

		for (const list of failed) void list.refetch({ cancelRefetch: false })
	}

	return (
		<Alert severity="warning" icon={false} className="mx-6 mb-4 w-auto shrink-0">
			<Flex justify="between" align="center" gap="md">
				<span>Couldn't refresh.</span>

				<Button
					type="button"
					prefix={<Icon icon={<RotateCw />} />}
					loading={failed.some((list) => list.fetchStatus !== 'idle')}
					onClick={retry}
				>
					Retry
				</Button>
			</Flex>
		</Alert>
	)
}
