/** What signs a request to Discogs. */
export type Credential = {
	/** The name of its pool of requests. Discogs counts the requests of each credential apart, and not those of each address (https://www.discogs.com/forum/thread/1188759). */
	pool: string
	/** Makes the `authorization` header of one request. Outside production it can give none, so that a proxy can add it. */
	authorize: () => string | undefined
}

/** A Discogs account that the server can read and edit. */
export type Account = Credential & { username: string }

/** The token of a user: a personal access token, or one of OAuth, which has a secret. */
export type UserToken = { token: string; secret?: string }
