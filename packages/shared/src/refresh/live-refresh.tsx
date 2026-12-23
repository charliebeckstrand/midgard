'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { checkBuild, readDocumentBuild } from './build'
import { everyVisibleMinute } from './every-visible-minute'
import { useNewBuild } from './use-new-build'

type LiveRefreshProps = {
	/** The data of the page is live now. */
	live: boolean
	/**
	 * The time that the data goes live, in milliseconds since the epoch, for a
	 * page that opens before it. The first refresh after it renders `live`.
	 */
	startsAt?: number
}

/**
 * Renders the page again on the server each minute while `live` holds, or after
 * `startsAt`. Thus live data moves without a reload, such as the scores of a
 * week in play in picks. The server caches of live data hold one minute. A
 * hidden tab skips the refresh, and a tab that comes back after a minute or more
 * refreshes at once.
 *
 * @remarks
 * Each refresh starts only after `checkBuild` gives `same`, so Next never
 * reloads the page for it. A minute with no answer skips the refresh. After
 * a deploy, the refresh stops, and `useNewBuild` gives `true`. The check of
 * each refresh is the only read of the build, so the page does not run the
 * watch of `useBuildWatch` too.
 *
 * An app that renders this component must serve `GET` of `shared/refresh/build`
 * at `/api/build`.
 */
export function LiveRefresh({ live, startsAt }: LiveRefreshProps) {
	const router = useRouter()

	const newBuild = useNewBuild()

	// The first read gives the build of the document, so it starts when the page hydrates.
	useEffect(() => {
		void readDocumentBuild()
	}, [])

	useEffect(() => {
		const start = live ? 0 : startsAt

		if (start === undefined || newBuild) return

		let active = true

		const stop = everyVisibleMinute(async () => {
			if (Date.now() < start) return

			if ((await checkBuild()) === 'same' && active) router.refresh()
		})

		return () => {
			active = false

			stop()
		}
	}, [live, startsAt, newBuild, router])

	return null
}
