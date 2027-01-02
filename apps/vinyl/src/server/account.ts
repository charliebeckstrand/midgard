/** What signs a request to Discogs. */
export type Credential = {
	/** The name of its pool of requests. Discogs counts the requests of each credential apart, and not those of each address (https://www.discogs.com/forum/thread/1188759). */
	pool: string
	/** The `authorization` header. Outside production it can be absent, so that a proxy can add it. */
	authorization?: string
}

/** A Discogs account that the server can read and edit. */
export type Account = Credential & { username: string }
