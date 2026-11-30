'use client'

import { useId, useMemo } from 'react'

/**
 * Options for {@link useIdScope}: an id to adopt in place of the generated one.
 *
 * @internal
 */
export type IdScopeOptions = {
	id?: string
}

/**
 * A stable id with a helper that derives related ids from it. It falls back to
 * a `useId`-generated base when no `id` is supplied.
 *
 * @param options.id - An explicit base id, which replaces the generated id.
 * @returns `{ id, sub }` where `id` is the stable base and `sub(suffix)`
 * derives a related id as `` `${id}-${suffix}` ``.
 *
 * @internal
 */
export function useIdScope(options?: IdScopeOptions) {
	const generatedId = useId()

	const id = options?.id ?? generatedId

	return useMemo(() => ({ id, sub: (suffix: string) => `${id}-${suffix}` }), [id])
}
