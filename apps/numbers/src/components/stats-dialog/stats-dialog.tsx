'use client'

import type { User } from 'auth'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { BarChart } from 'ui/modules/chart'
import { useIntl } from 'ui/primitives/intl'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Stat, StatLabel, StatValue, StatValueSkeleton } from 'ui/stat'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { TabContent, TabContents } from 'ui/tabs'
import { Text } from 'ui/text'
import type { Mode, ModeStats } from '../../api/stats-api'
import { useStats } from '../../queries/stats-queries'
import { ROUTE_LABELS } from '../../utilities/seed'
import { VerifyEmailNote } from '../verify-email-note'

/** Props for {@link StatsDialog}. */
export type StatsDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The signed-in user. The menu shows Stats only to a signed-in reader. */
	user: User
	/** The mode of the page, whose tab the dialog shows when it opens. */
	mode: Mode
}

/** One tile: its label, and its value, or none while the stats load. */
type Tile = [label: string, value: string | undefined]

/**
 * A row of tiles of equal width, with a skeleton for each value that loads. The
 * row asks its parent for the width of its content, not of its widest tile
 * times the count. Thus two rows share a line when their content fits. A
 * skeleton is as wide as a value, so the rows wrap as they do with the values.
 */
function TileRow({ tiles }: { tiles: readonly Tile[] }) {
	return (
		<Flex gap="lg" flex="auto">
			{tiles.map(([label, value]) => (
				<Stat key={label} className="flex-1">
					<StatLabel>{label}</StatLabel>

					{value === undefined ? (
						<StatValueSkeleton className="w-14" />
					) : (
						<StatValue>{value}</StatValue>
					)}
				</Stat>
			))}
		</Flex>
	)
}

/**
 * The tiles of the stats of `mode`, from {@link ModeStats}, or skeletons while
 * they load. Vs CPU also shows Win %, the share of the runs that beat the CPU,
 * which is empty until the first run that counts toward it. From a thousand,
 * Played is compact, such as 1.2K.
 *
 * The four tiles of Vs CPU are two pairs. The pairs share one line while their
 * content fits, and the second pair goes below the first when it does not.
 */
function ModeTiles({ mode, stats }: { mode: Mode; stats: ModeStats | undefined }) {
	const intl = useIntl()

	const count = (value: number) =>
		intl.formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 })

	const decimal = (value: number) => intl.formatNumber(value, { maximumFractionDigits: 1 })

	const percent = (value: number | null) =>
		value === null ? '–' : intl.formatNumber(value, { style: 'percent', maximumFractionDigits: 0 })

	const played: Tile = ['Played', stats && count(stats.played)]

	const best: Tile = ['Best', stats && (stats.best === null ? '–' : intl.formatNumber(stats.best))]

	const average: Tile = [
		'Average',
		stats && (stats.average === null ? '–' : decimal(stats.average)),
	]

	return (
		<Stack gap="lg">
			{mode === 'vsCpu' ? (
				<Flex wrap gap="lg">
					<TileRow tiles={[played, best]} />

					<TileRow tiles={[average, ['Win %', stats && percent(stats.winRate)]]} />
				</Flex>
			) : (
				<TileRow tiles={[played, best, average]} />
			)}

			{/* The first number always has an empty slot, so no run scores 0. */}
			{stats && stats.played > 0 ? (
				<BarChart
					aria-label="Runs by score"
					data={stats.scores.slice(1).map((runs, index) => ({ score: String(index + 1), runs }))}
					series={[{ xKey: 'score', yKey: 'runs', yName: 'Runs' }]}
					axes={{ y: { integer: true } }}
				/>
			) : null}
		</Stack>
	)
}

/**
 * The stats of a signed-in reader with a verified email, by mode. The tab of
 * `mode` shows first.
 */
function SignedInStats({ mode }: { mode: Mode }) {
	const { data, isError } = useStats(true)

	if (isError) return <Text>The stats could not be loaded. Try again later.</Text>

	return (
		<Segment activation="manual" defaultValue={mode}>
			<Stack gap="lg">
				<SegmentControl aria-label="Mode">
					<SegmentItem value="solo">{ROUTE_LABELS.solo}</SegmentItem>
					<SegmentItem value="vsCpu">{ROUTE_LABELS.vsCpu}</SegmentItem>
				</SegmentControl>

				<TabContents animate="slide">
					<TabContent value="solo">
						<ModeTiles mode="solo" stats={data?.solo} />
					</TabContent>

					<TabContent value="vsCpu">
						<ModeTiles mode="vsCpu" stats={data?.vsCpu} />
					</TabContent>
				</TabContents>
			</Stack>
		</Segment>
	)
}

/** What the dialog shows: the stats, or why the reader has none. */
function StatsContent({ user, mode }: { user: User; mode: Mode }) {
	if (!user.is_verified) {
		return <VerifyEmailNote>Verify your email to keep the stats of your runs.</VerifyEmailNote>
	}

	return <SignedInStats mode={mode} />
}

/**
 * The stats of a signed-in reader, from the Stats item of the header menu. A
 * reader with no verified email gets a line that asks for the verification,
 * with a button that sends the link, and the dialog sends no request for the
 * stats.
 *
 * The dialog opens on the tab of the mode of the page, such as Vs CPU on a run
 * against the CPU.
 */
export function StatsDialog({ open, onOpenChange, user, mode }: StatsDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogPanel width="sm" footer={false}>
				<DialogHeader closable>
					<DialogTitle>Stats</DialogTitle>
				</DialogHeader>

				<DialogBody>
					<StatsContent user={user} mode={mode} />
				</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
