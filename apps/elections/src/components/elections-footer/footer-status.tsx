'use client'

import { useState } from 'react'
import { FOCUS_RING } from 'shared/focus-ring'
import { useBuildWatch } from 'shared/refresh'
import { cn } from 'ui/core'
import { Loading } from 'ui/loading'
import { StatusDot } from 'ui/status'
import { Flex } from 'ui/structure/flex'
import { TimeAgo } from 'ui/time-ago'

/** Props for {@link FooterStatus}. */
export type FooterStatusProps = {
	/** Votes are still counted, so the status shows an amber dot that pulses. */
	counting: boolean
	/** The newest update of the results on the page, as an ISO time, or `null` for a page with none. */
	updated: string | null
}

/**
 * The status of the count in the footer: the age of the newest update. After
 * a deploy, a line under the status names the new build, and its Refresh
 * button reloads the whole page.
 */
export function FooterStatus({ counting, updated }: FooterStatusProps) {
	const newBuild = useBuildWatch()
	const [reloading, setReloading] = useState(false)

	function reload() {
		setReloading(true)

		window.location.reload()
	}

	return (
		<Flex as="span" direction="col" align="start" gap="sm">
			{updated === null ? null : (
				<Flex as="span" gap="sm">
					{counting ? <StatusDot status="warning" pulse /> : null}

					<span>
						{counting ? 'Counting' : 'Counted'}
						{', updated '}
						<TimeAgo value={updated} />
					</span>
				</Flex>
			)}

			{newBuild ? (
				<span>
					{'New build available. '}
					{/* Keep the button in the line so the spinner cannot change where it wraps. */}
					<span className="relative inline-block">
						<button
							type="button"
							onClick={reload}
							disabled={reloading}
							className={cn(
								'cursor-pointer underline underline-offset-2 disabled:invisible',
								FOCUS_RING,
							)}
						>
							Refresh
						</button>

						{reloading ? (
							<Loading size="xs" label="Refreshing" className="absolute inset-0 m-auto" />
						) : null}
					</span>
				</span>
			) : null}
		</Flex>
	)
}
