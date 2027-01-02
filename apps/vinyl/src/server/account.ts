/** What signs a request to Discogs. */
export type Credential = {
	/** The name of its pool of requests. Discogs counts the requests of each credential apart. */
	pool: string
	/** The `authorization` header. Outside production it can be absent, so that a proxy can add it. */
	authorization?: string
}

/** A Discogs account that the server can read and edit. */
export type Account = Credential & { username: string }
