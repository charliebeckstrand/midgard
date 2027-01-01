'use client'

import { CircleCheck, Landmark } from 'lucide-react'
import { FOCUS_RING } from 'shared/focus-ring'
import { cn } from 'ui/core'
import { useHasHover } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { StatusDot } from 'ui/status'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { Tooltip } from 'ui/tooltip'
import { reportingDigits } from '../../utilities/race-math'
import { PercentOdometer } from '../percent-odometer'

/**
 * The call of a race: a solid green dot, or a pulsing amber dot while the race
 * is not called. The palette green is a call, and only a party with green in its name shares it. The dot has the
 * name `Called` or `Not called` for screen readers.
 */
export function CallDot({ called }: { called: boolean }) {
	return called ? (
		<StatusDot status="active" label="Called" />
	) : (
		<StatusDot status="warning" pulse label="Not called" />
	)
}

/** The mark of a winner after the name: a green circle check, named `Winner` for screen readers. */
export function WinnerMark() {
	return (
		<span className="inline-flex shrink-0 text-green-600 dark:text-green-500">
			<Icon icon={<CircleCheck />} size="sm" label="Winner" />
		</span>
	)
}

/** The tooltip shows the name of the button and adds no description. */
export function IncumbentMark() {
	const trigger = useHasHover() ? 'hover' : 'click'

	return (
		<Tooltip trigger={trigger} content>
			<button
				type="button"
				aria-label="Incumbent"
				className={cn('inline-flex shrink-0', FOCUS_RING)}
			>
				<Icon icon={<Landmark />} size="sm" className="text-zinc-500 dark:text-zinc-400" />
			</button>
		</Tooltip>
	)
}

/**
 * The percent reporting of a race with its call dot before it, so the two read
 * as one fact.
 */
export function ReportingRow({ reporting, called }: { reporting: number; called: boolean }) {
	return (
		<Text as="div" tone="muted" className="text-sm/6">
			<Flex wrap gap="sm">
				<CallDot called={called} />

				<span>
					<PercentOdometer
						value={reporting}
						digits={reportingDigits(reporting)}
						roundingMode="trunc"
					/>{' '}
					reporting
				</span>
			</Flex>
		</Text>
	)
}
