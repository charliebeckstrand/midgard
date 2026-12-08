/**
 * Kokkaku skeleton: calendar. The silhouette has the structure of the real
 * month grid, so it has the height of a calendar that shows a month of five
 * weeks at each width step.
 *
 * `row` is the height of the header row: the height of a button, because the
 * row holds buttons. `day` is the height of each day row: the height of a
 * button, and on a coarse pointer the side of a cell (40, 44, or 48 px). It
 * reads `--ui-calendar-day`, which the root of the kata sets, so the day grid
 * and the silhouette have one row height. The width of the silhouette is the
 * width of the calendar root, which the kata gives.
 * The square weekday row comes from the `weekday` slot of the kata. Each
 * measure is a stepped `density-*` class, so the silhouette takes the step of
 * its nearest density scope, as the calendar does.
 *
 * Layer: kiso · Concern: skeleton form · Unit: calendar
 */

import { dan } from '../dan'

export const calendar = {
	row: dan.size.calendar.row,
	/**
	 * The height of a day row: a button, and on a coarse pointer the side of a
	 * cell. The root of the calendar sets `--ui-calendar-day`.
	 */
	day: 'h-(--ui-calendar-day)',
} as const
