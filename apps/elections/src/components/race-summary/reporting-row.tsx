'use client'

import { CalendarClock, CircleCheck, Landmark, Swords } from 'lucide-react'
import type { ReactElement } from 'react'
import { FOCUS_RING } from 'shared/focus-ring'
import { cn } from 'ui/core'
import { useHasHover } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { StatusDot } from 'ui/status'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'
import { PercentOdometer } from '../percent-odometer'

/**
 * The call of a race: a solid green dot, or a pulsing amber dot while the race
 * is not called. Green is a call, and only a party with green in its name shares it. The dot has the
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

/**
 * A gray icon that a tooltip names. A hover opens the tooltip on a device with
 * a mouse or a pen. A touch screen gives no hover, so a tap opens it there. A
 * screen reader hears the name of the button.
 */
function NamedMark({ icon, label }: { icon: ReactElement; label: string }) {
	const trigger = useHasHover() ? 'hover' : 'click'

	return (
		<Tooltip trigger={trigger}>
			<TooltipTrigger>
				<button type="button" className={cn('inline-flex shrink-0', FOCUS_RING)}>
					<Icon icon={icon} size="sm" label={label} className="text-zinc-500 dark:text-zinc-400" />
				</button>
			</TooltipTrigger>

			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	)
}

/** The mark of an incumbent after the name: a landmark, which a tooltip names `Incumbent`. */
export function IncumbentMark() {
	return <NamedMark icon={<Landmark />} label="Incumbent" />
}

/** The mark of a runoff after the crumb of the race: two swords, which a tooltip names `Runoff`. */
export function RunoffMark() {
	return <NamedMark icon={<Swords />} label="Runoff" />
}

/**
 * The mark of a special election after the crumb of the race: a calendar with a
 * clock, which a tooltip names `Special election`.
 */
export function SpecialElectionMark() {
	return <NamedMark icon={<CalendarClock />} label="Special election" />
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
						digits={reporting === 100 ? 0 : 1}
						roundingMode="trunc"
					/>{' '}
					reporting
				</span>
			</Flex>
		</Text>
	)
}
