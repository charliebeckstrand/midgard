'use client'

import { use } from 'react'
import { useKeyedValue } from '../../hooks/use-keyed-value'
import type { CurrentPathMatch } from './context'
import { CurrentPathContext } from './context'

/**
 * Reads whether `href` matches the current path of the nearest `UIProvider`.
 *
 * @returns `false` without an `href`, or outside a provider that has a `pathname`.
 * The caller renders only when the result changes.
 * @internal
 */
export function useCurrentPathMatch(
	href: string | undefined,
	match: CurrentPathMatch = 'exact',
): boolean {
	const store = use(CurrentPathContext)

	return useKeyedValue(store?.[match] ?? null, href, false)
}
