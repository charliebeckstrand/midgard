'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { StoredChoice } from '../utilities/stored-choice'
import {
	readChoice,
	restoreChoiceCookie,
	subscribeChoices,
	writeChoice,
} from '../utilities/stored-choice'

/**
 * One stored choice of the reader, such as a choice of appearance. The server
 * render and the hydration render use the fallback of the choice, and the
 * stored value applies in the render after hydration. Thus a reader can put
 * the value in the markup. A choice that is only in `localStorage` gets its
 * cookie back.
 *
 * @internal
 */
export function useStoredChoice<T extends string>(choice: StoredChoice<T>) {
	const value = useSyncExternalStore(
		subscribeChoices,
		() => readChoice(choice),
		() => choice.fallback,
	)

	useEffect(() => restoreChoiceCookie(choice), [choice])

	const setValue = useCallback((next: T) => writeChoice(choice, next), [choice])

	return [value, setValue] as const
}
