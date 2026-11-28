import { StrictMode, startTransition } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { HydratedRouter } from 'react-router/dom'
import { eventsRootOptions, startEvents } from 'ui/events'
import { startDebug } from '../debug/debug.ts'
import { sendReport } from '../debug/report.ts'
import { routerEvents } from '../debug/router.ts'
import { DOCS_SOURCES } from '../debug/sources.ts'
import { DocumentLocale } from './context.ts'
import { readDocumentLocale } from './language.ts'
import { endStaleBuildWatch, watchFailedLoads, watchStaleBuild } from './stale-build.tsx'

// A deploy replaces the hashed file names under an open tab, so the load of a
// chunk can fail. React Router reloads the page when a navigation cannot load
// its route, and the reload gets the new names. A load that fails in the
// background, such as a prefetch or a load in idle time, does not reload the
// page, as the reload closes what the reader has open. Before this module
// runs, the head script of `stale-build.tsx` reloads the page when a file of
// the page fails to load. After it, the page reloads when a deploy replaced
// its build, and a chunk that fails to load is fetched again, so the next
// reload in WebKit gets a good copy.
endStaleBuildWatch()

watchStaleBuild()

watchFailedLoads()

// While the events run, the store records from before hydration: the sources
// of the docs, and the script calls that scroll or move the focus. The demo
// port shows Send in the view of a report.
await startEvents({ sources: DOCS_SOURCES, calls: true, sendReport })

// With `?debug` in the address, the debug tools of the tab start before
// hydration, so they see the script calls of the hydration (`debug/debug.ts`).
// They start after the events, so the first frame after their patch is the
// real caller, and not the patch of the events.
await startDebug()

// The page hydrates in the locale that the HTML rendered in.
const locale = readDocumentLocale()

startTransition(() => {
	hydrateRoot(
		document,
		<StrictMode>
			<DocumentLocale value={locale}>
				<HydratedRouter {...routerEvents} />
			</DocumentLocale>
		</StrictMode>,
		// The bugs of React reach the events through the error callbacks of the root.
		eventsRootOptions,
	)
})
