import { getSchedule } from './scoreboard'

/** The route context of a path that names a season and a week, such as `/api/predictions/2026/5`. */
export type WeekPathContext = { params: Promise<{ season: string; week: string }> }

/** The season and the week of the path, or `null` for a path that names no week of the schedule. */
export async function readWeekPath({
	params,
}: WeekPathContext): Promise<{ season: number; week: number } | null> {
	const { season, week } = await params

	const year = Number(season)

	const number = Number(week)

	const schedule = await getSchedule()

	return schedule.season === year && schedule.weeks.some((entry) => entry.number === number)
		? { season: year, week: number }
		: null
}
