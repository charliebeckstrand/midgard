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
 * render and the hydration render use the fallback of the choice, and the
 * stored value applies in the render after hydration. Thus a reader can put
 * the value in the markup.
 *
 * With `hydrateFromCookie`, the hydration render uses the value in the cookie
 * of the choice, which the server also reads for the marks of the root
 * element (`readHydrationChoice`). Thus, for a choice that has its cookie, the
 * value does not change after hydration, and a context that carries the
 * choice does not change. A choice that is only in `localStorage` hydrates
 * with the fallback, gets its cookie back, and changes one time after
 * hydration. `AppearanceProvider` reads each choice this way.
 *
 * @remarks With `hydrateFromCookie`, the value of the hydration render can
 * differ from the value of the server render. Thus such a reader must not put
 * the value in the markup. The markup comes from CSS on the root marks.
 * `stored-choice-boundary.test.ts` lists each reader.
 *
 * @param options.hydrateFromCookie - Whether the hydration render reads the
 * cookie of the choice.
 * @internal
 */
export function useStoredChoice<T extends string>(
	choice: StoredChoice<T>,
	{ hydrateFromCookie = false }: { hydrateFromCookie?: boolean } = {},
) {
	const value = useSyncExternalStore(
		subscribeChoices,
		() => readChoice(choice),
		() => (hydrateFromCookie ? readHydrationChoice(choice) : choice.fallback),
	)

	useEffect(() => restoreChoiceCookie(choice), [choice])

	const setValue = useCallback((next: T) => writeChoice(choice, next), [choice])

	return [value, setValue] as const
}
