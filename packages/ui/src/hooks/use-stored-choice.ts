'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import {
	readChoice,
	readHydrationChoice,
	restoreChoiceCookie,
	type StoredChoice,
	subscribeChoices,
	writeChoice,
} from '../utilities/stored-choice'

/**
 * One stored choice of the reader, such as a choice of appearance. The server
 * render uses the fallback of the choice. The hydration render uses the value
 * in the cookie of the choice, which the server also reads for the marks of
 * the root element (`readHydrationChoice`). Thus, for a choice that has its
 * cookie, the value does not change after hydration, and a context that
 * carries the choice does not change. A choice that is only in `localStorage`
 * hydrates with the fallback, gets its cookie back, and changes one time after
 * hydration.
 *
 * With `markup`, the server render and the hydration render both use the
 * fallback, and the stored value applies in the render after hydration. A
 * reader that puts the value in the markup gives `markup`.
 *
 * @remarks Without `markup`, the value of the hydration render can differ from
 * the value of the server render. Thus such a reader must not put the value in
 * the markup. The markup comes from CSS on the root marks, or the reader gives
 * `markup`. `stored-choice-boundary.test.ts` lists each reader.
 *
 * @param options.markup - Whether the reader puts the value in the markup.
 * @internal
 */
export function useStoredChoice<T extends string>(
	choice: StoredChoice<T>,
	{ markup = false }: { markup?: boolean } = {},
) {
	const value = useSyncExternalStore(
		subscribeChoices,
		() => readChoice(choice),
		() => (markup ? choice.fallback : readHydrationChoice(choice)),
	)

	useEffect(() => restoreChoiceCookie(choice), [choice])

	const setValue = useCallback((next: T) => writeChoice(choice, next), [choice])

	return [value, setValue] as const
}
