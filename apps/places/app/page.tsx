import { requireGateway, requireSession } from 'auth'
import { seed } from 'shared/queries'
import { DayTextProvider } from '@/components/day-text'
import { PlacesApp } from '@/components/places-app'
import { flags } from '@/flags'
import { mimir } from '@/server/mimir'
import { dayTexts } from '@/utilities/day-text'
import { regionSeed } from '@/utilities/places-grouping'

/**
 * The page reads the session, the places, the trips, and (while
 * `flags.visitedRegions` is on) the visits before it renders. The route blocks,
 * because the app must know them on the first frame, as the comment of the page
 * tells.
 */
export const instant = false

/**
 * The one page. Every surface below it is interactive (the map, the filter bar,
 * the drawers), and every fetch runs through TanStack Query, so the page exists
 * to mount the client tree.
 *
 * `requireSession` checks the session on the gateway, and sends a guest to
 * `/login`. The page hands the user to the menu of the app. The reads of the
 * records start with that check and do not wait for it, because the gateway
 * checks the session of each read itself. The page still reads the answer of
 * the check first. Thus an ended session goes to `/login`, and not to the error
 * page of a refused read.
 *
 * While `flags.visitedRegions` is on, the page also reads the visited set of the
 * user, the same set that `/api/visits` gives, and hands it to the app as the
 * first value of that query.
 * The Visited toggle in the header shows a state that the reader looks for, so
 * it must paint its true state on the first frame. A placeholder there would
 * only hold a shape where the server already knows the answer. The set is small:
 * at most one name for each region the reader marked.
 *
 * It reads the trips the same way, for the same reason: the Show filter, My
 * trips, and the trip squares must be right on the first frame.
 *
 * It reads the places of the user in the same way, the same list that
 * `/api/places` gives. The filter bar shows only when there are places, so the
 * app must know the list on the first frame. If not, the bar comes in when the
 * list lands, and the map under it gets smaller.
 *
 * The page also writes the text of each day of a visit and each span of a
 * trip (`dayTexts`), so a reload paints the dates, and the browser does not
 * write them again at hydration.
 *
 * It also finds the region of each record (`regionSeed`), so the browser does
 * not find it again at hydration.
 *
 * The page renders the app with no Suspense boundary. The route blocks, so
 * `useSearchParams` reads the address of the request, and the markup of the app
 * is in the document. A boundary streams its content in a hidden segment, and
 * React later moves the segment into the page, at times from an animation
 * frame callback. In WebKit, a scroll-driven animation on an element that comes
 * in from that callback has no effect in that paint. Thus the edge fade of the
 * filter bar blinked.
 */
export default async function Page() {
	// The visits only while the visited regions feature is on, because nothing
	// else reads them.
	const reads = Promise.all([
		requireGateway('/api/places', () => mimir.GET('/api/places')),
		requireGateway('/api/trips', () => mimir.GET('/api/trips')),
		flags.visitedRegions
			? requireGateway('/api/visits', () => mimir.GET('/api/visits'))
			: undefined,
	])

	// The redirect of an ended session leaves the reads with no reader, and Node
	// reports a refused promise that nothing reads.
	reads.catch(() => {})

	const { user } = await requireSession()

	const [places = [], trips = [], visits = { states: [], countries: [] }] = await reads

	return (
		<DayTextProvider texts={dayTexts(places, trips)}>
			<PlacesApp
				user={user}
				places={seed(places)}
				trips={seed(trips)}
				visits={seed(visits)}
				regions={regionSeed(places, trips)}
			/>
		</DayTextProvider>
	)
}
