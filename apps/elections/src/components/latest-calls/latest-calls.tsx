'use client'

import { usePathname } from 'next/navigation'
import { inPlaceClick } from 'shared/in-place-click'
import { Heading } from 'ui/heading'
import { List, ListDescription, ListItem, ListLabel } from 'ui/list'
import { Stack } from 'ui/structure/stack'
import { Swatch } from 'ui/swatch'
import { Text } from 'ui/text'
import { TimeAgo } from 'ui/time-ago'
import type { Election } from '../../elections/registry'
import { useDrawerGo } from '../../hooks/use-drawer'
import { readError } from '../../queries/read-error'
import { useLatestCalls } from '../../queries/view-queries'
import { districtName, drawerHref } from '../../utilities/elections-url'
import { surname } from '../../utilities/race-math'
import type { RaceCall, RaceEntry } from '../../utilities/results'
import { entryKey, entryStep, raceKind } from '../../utilities/results'
import { RaceHeading } from '../race-heading'
import { RetryAlert } from '../retry-alert'

/** The overview can show the national totals and closest races while the call times load. */
export function LatestCallsSection({ election }: { election: Election }) {
	const read = useLatestCalls(election)

	const latest = read.data

	if (latest === null) return null

	const error = readError(read, latest !== undefined)

	return (
		<section>
			<Stack gap="sm">
				<Heading level={2}>Latest calls</Heading>

				{error === null ? null : <RetryAlert description="The calls did not load." error={error} />}

				{read.isPending && error === null ? (
					<Text tone="muted" className="text-sm">
						Loading calls…
					</Text>
				) : null}

				{latest?.incomplete ? (
					<Text tone="muted" className="text-sm">
						Some call times are unavailable.
					</Text>
				) : null}

				{latest && (latest.calls.length > 0 || !latest.incomplete) ? (
					<LatestCalls election={election} calls={latest.calls} />
				) : null}
			</Stack>
		</section>
	)
}

/**
 * The race of a call with its office, under the winner: `Virginia Senate`, or
 * `Texas House 3rd District`.
 */
function raceName(entry: RaceEntry): string {
	const office = `${entry.region.name} ${entry.contest.label}`

	return entry.district === null ? office : `${office} ${districtName(entry.district)}`
}

/**
 * The newest calls, newest first, as a plain List: the winner, the race with
 * its office under it, and how long ago. Each row is a link to the race, and a
 * plain click opens the race in the Drawer in place.
 */
export function LatestCalls({
	election,
	calls,
}: {
	election: Election
	calls: readonly RaceCall[]
}) {
	const go = useDrawerGo(election)

	const pathname = usePathname()

	if (calls.length === 0) {
		return (
			<Text tone="muted" className="text-sm">
				No race called yet.
			</Text>
		)
	}

	return (
		<List
			variant="plain"
			items={calls}
			getKey={(call) => entryKey(call.entry)}
			aria-label="Latest calls"
		>
			{(call) => (
				<ListItem
					href={drawerHref(pathname, entryStep(call.entry))}
					onClick={inPlaceClick(() => go(entryStep(call.entry)))}
					prefix={<Swatch color={call.winner.slot} label={call.winner.party} />}
					suffix={
						<Text as="span" tone="muted">
							<TimeAgo value={call.at} />
						</Text>
					}
				>
					<RaceHeading as="span" overline={raceKind(call.entry)}>
						<ListLabel>{surname(call.winner.name)} wins</ListLabel>
					</RaceHeading>

					<ListDescription>{raceName(call.entry)}</ListDescription>
				</ListItem>
			)}
		</List>
	)
}
