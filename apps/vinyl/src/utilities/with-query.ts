/** The query of a request, as Next gives it to a page. */
export type Query = Record<string, string | string[] | undefined>

/** The address of the page at `path` with `query`, for a redirect that keeps what the address opens. */
export function withQuery(path: string, query: Query): string {
	const params = new URLSearchParams()

	for (const [param, value] of Object.entries(query)) {
		for (const one of [value ?? []].flat()) params.append(param, one)
	}

	return params.size === 0 ? path : `${path}?${params}`
}
