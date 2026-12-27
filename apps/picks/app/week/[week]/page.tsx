import { requireSession } from 'auth'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { LiveRefresh } from 'shared/refresh'
import { Container } from 'ui/structure/container'
import { Text } from 'ui/text'
import { GameCard, GameGrid } from '@/components/game-card'
import { PageFrame } from '@/components/page-frame'
import { PicksHeader } from '@/components/picks-header'
import { TallyTotal } from '@/components/tally-total'
import { getSeasonPicks } from '@/server/mimir'
import { getSchedule, getWeekGames, inPlay, playStart, withClosingLines } from '@/server/scoreboard'
import type { Schedule, Week } from '@/types'
import { tallyWeek } from '@/utilities/grade'
import { weekClosed } from '@/utilities/locks'

/** The page reads the session and the picks of the user before it renders. */
export const instant = false

type Params = { params: Promise<{ week: string }> }

/** The week of the schedule that the path segment names, if any. */
function findWeek(schedule: Schedule, segment: string): Week | undefined {
	return schedule.weeks.find((entry) => String(entry.number) === segment)
}

/**
 * The title of the page: the label of the week, such as `Week 3`.
 *
 * @remarks
 * The title depends on the path segment, so the function reads the schedule
 * only after the params. At build, the params of the route are not known, so
 * the build does not read the scoreboard of ESPN.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
	const { week: segment } = await params

	return { title: findWeek(await getSchedule(), segment)?.label }
}

/**
 * One week: the record and the points of the week, where a pick is graded,
 * over a card for each game. A week that takes no more picks and has none
 * says so.
 */
export default async function WeekPage({ params }: Params) {
	const { user } = await requireSession()

	const [{ week: segment }, schedule] = await Promise.all([params, getSchedule()])

	const week = findWeek(schedule, segment)

	if (week === undefined) notFound()

	const [feedGames, picks] = await Promise.all([
		getWeekGames(schedule.season, week.number),
		getSeasonPicks(schedule.season),
	])

	const weekPicks = picks[week.number] ?? {}

	const games = await withClosingLines(feedGames, weekPicks)

	const now = Date.now()

	const skipped = Object.keys(weekPicks).length === 0 && weekClosed(games, now)

	return (
		<PageFrame header={<PicksHeader user={user} week={week.label} />}>
			<LiveRefresh live={inPlay(games, now)} startsAt={playStart(games)} />

			<Container width="full" padding="lg" className="py-6">
				{games.length === 0 ? (
					<Text tone="muted">No games this week.</Text>
				) : (
					<>
						<TallyTotal tally={tallyWeek(games, weekPicks)} className="mb-6" />

						{skipped ? (
							<Text tone="muted" className="mb-6">
								No picks this week.
							</Text>
						) : null}

						<GameGrid>
							{games.map((game) => (
								<GameCard key={game.id} game={game} pick={weekPicks[game.id]} />
							))}
						</GameGrid>
					</>
				)}
			</Container>
		</PageFrame>
	)
}
