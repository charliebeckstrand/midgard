// The environment of the server of an app: of its image (`serve-next.ts`), and
// of its routes. This is the one file of `shared` that reads or writes
// `process.env`.

/** The settings of the server, from the variables that the image sets. */
export type ServerEnv = {
	/** `PORT`, else 3000. */
	port: number
	/** `HOSTNAME`, else `0.0.0.0`. */
	hostname: string
	/** `KEEP_ALIVE_TIMEOUT` in ms, else `undefined` for the default of Node. */
	keepAliveTimeout: number | undefined
}

/** Reads the settings of the server, as the `server.js` of Next does. */
export function readServerEnv(): ServerEnv {
	const keepAlive = Number.parseInt(process.env.KEEP_ALIVE_TIMEOUT ?? '', 10)

	return {
		port: Number.parseInt(process.env.PORT ?? '', 10) || 3000,
		hostname: process.env.HOSTNAME || '0.0.0.0',
		keepAliveTimeout: Number.isFinite(keepAlive) && keepAlive >= 0 ? keepAlive : undefined,
	}
}

/** Whether `next dev` runs the app, which has no build. */
export function isDevServer(): boolean {
	return process.env.NODE_ENV === 'development'
}

/**
 * Sets the variables that Next reads at the start, as the `server.js` of Next
 * does: production mode, and the config of the build, `conf`.
 */
export function writeNextEnv(conf: Record<string, unknown>): void {
	// The types of Next make `NODE_ENV` read-only, so the write goes through `Object.assign`.
	Object.assign(process.env, {
		NODE_ENV: 'production',
		__NEXT_PRIVATE_STANDALONE_CONFIG: JSON.stringify(conf),
	})
}

/** The value of `name`, or `undefined` outside production when it is not set. */
function readSecret(name: string, reason: string): string | undefined {
	// The deployment puts an empty text in the place of a secret that is not set.
	const value = process.env[name] || undefined

	if (!value && process.env.NODE_ENV === 'production')
		throw new Error(`${name} is not set: ${reason}`)

	return value
}

/**
 * The key and the secret of the vinyl app on Discogs, from
 * `DISCOGS_CONSUMER_KEY` and `DISCOGS_CONSUMER_SECRET`. Outside production they
 * can be `undefined`, so that a proxy can add a token to a request that has none.
 *
 * @remarks It is a function, because `next build` loads the routes of an app
 * without the secrets.
 */
export function discogsApp(): { key: string; secret: string } | undefined {
	const reason = 'Discogs answers no request without it.'

	const key = readSecret('DISCOGS_CONSUMER_KEY', reason)

	const secret = readSecret('DISCOGS_CONSUMER_SECRET', reason)

	return key && secret ? { key, secret } : undefined
}

/**
 * The text that encrypts the cookies of the vinyl app, from
 * `VINYL_SESSION_KEY`. A new value signs each user out. Outside production it can
 * be `undefined`.
 */
export function vinylSessionKey(): string | undefined {
	return readSecret('VINYL_SESSION_KEY', 'the vinyl app encrypts its cookies with it.')
}
