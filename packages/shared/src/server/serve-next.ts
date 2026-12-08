import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import type { Socket } from 'node:net'
import path from 'node:path'
import { readServerEnv, writeNextEnv } from './env'
import { markHtml } from './mark-html'

// The server of a Next app in its image, in place of the `server.js` of the
// standalone output. It runs Next through the custom-server API, and it puts
// two layers in front of the handler of Next:
//
//   1. Compression, as Next does with `compress`. The `compress` setting of
//      Next is off, so the layer below reads plain HTML.
//   2. `markHtml`, which writes the stored settings of the reader on the root
//      element of each HTML page. Thus the first paint shows the theme, the
//      density, the motion, and the sidebar of the reader, with no script
//      before the paint (CONVENTIONS §3.13). The static shell of a
//      route stays the same for each reader, so Cache Components keeps it.
//
// The Dockerfile copies the bundle of this file (`dist/serve-next.js`) beside
// the `server.js` of the app, and runs it. `next` resolves from the
// `node_modules` of the standalone output.

/** The type of the compression middleware that Next bundles. */
type Middleware = (request: IncomingMessage, response: ServerResponse, next: () => void) => void

/** The custom-server API of Next, as this server uses it. */
type NextServer = {
	prepare: () => Promise<void>
	getRequestHandler: () => (request: IncomingMessage, response: ServerResponse) => Promise<void>
	close: () => Promise<void>
}

type NextFactory = (options: {
	dev: boolean
	dir: string
	conf: Record<string, unknown>
	hostname: string
	port: number
}) => NextServer

/**
 * Starts the server of the Next app whose standalone folder is `dir`, on
 * `PORT` and `HOSTNAME`, as the `server.js` of Next does.
 */
export async function serveNext(dir: string): Promise<void> {
	const require = createRequire(path.join(dir, 'server.js'))

	process.chdir(dir)

	const { port, hostname, keepAliveTimeout } = readServerEnv()

	const { config } = JSON.parse(
		readFileSync(path.join(dir, '.next', 'required-server-files.json'), 'utf8'),
	) as {
		config: Record<string, unknown>
	}

	// The compression layer below compresses each response. Next must not, or
	// the HTML reaches `markHtml` compressed.
	const conf = { ...config, compress: false }

	writeNextEnv(conf)

	const next = require('next') as NextFactory

	const compression = require('next/dist/compiled/compression') as () => Middleware

	const app = next({ dev: false, dir, conf, hostname, port })

	await app.prepare()

	const { server, stop } = createAppServer({
		handle: app.getRequestHandler(),
		compress: compression(),
		close: () => app.close(),
		exit: (code) => process.exit(code),
	})

	if (keepAliveTimeout !== undefined) server.keepAliveTimeout = keepAliveTimeout

	process.once('SIGTERM', () => stop(143))

	process.once('SIGINT', () => stop(130))

	server.listen(port, hostname, () => {
		console.log(`Ready on http://${hostname}:${port}`)
	})
}

/** What {@link createAppServer} runs: the handler of Next, its compression, and the steps of a stop. */
export type AppServerOptions = {
	handle: (request: IncomingMessage, response: ServerResponse) => Promise<void>
	compress: Middleware
	/** Closes Next after the last request. */
	close: () => Promise<void>
	/** Ends the process with the code of the signal. */
	exit: (code: number) => void
}

/**
 * The HTTP server in front of Next, and the stop that a signal starts.
 *
 * Node is the first process of the image, and that process ignores a signal
 * that has no handler. Thus the server stops on a signal as the `server.js` of
 * Next does: it takes no new connection, lets the open requests end, closes
 * Next, and exits with the code of the signal.
 *
 * A keep-alive connection that keeps sending requests would keep the server
 * open, as a load balancer does. Thus after a stop starts, each connection
 * closes when its response ends.
 */
export function createAppServer({ handle, compress, close, exit }: AppServerOptions) {
	let stopping = false

	// The responses that are not yet sent, with their connections.
	const open = new Map<ServerResponse, Socket | null>()

	const server = createServer((request, response) => {
		if (stopping) response.shouldKeepAlive = false

		open.set(response, response.socket)

		response.once('close', () => open.delete(response))

		compress(request, response, () => {
			markHtml(request, response)

			// A failed request gets a 500, as in the `server.js` of Next. Without the
			// catch, the rejection stops the process and each open request fails.
			// The client writes the URL, so the URL is an argument of `%s`. In the
			// format string, a specifier in the URL takes the error as its value.
			handle(request, response).catch((error: unknown) => {
				console.error('Failed to handle request for %s', request.url, error)

				response.statusCode = 500

				response.end('Internal Server Error')
			})
		})
	})

	function stop(code: number) {
		if (stopping) return

		stopping = true

		// A response that has sent its headers already said keep-alive, so its
		// connection ends when the response does.
		for (const [response, socket] of open) {
			if (response.headersSent) response.once('finish', () => socket?.end())
			else response.shouldKeepAlive = false
		}

		// The close also ends each idle connection.
		server.close(() => {
			void close().finally(() => exit(code))
		})
	}

	return { server, stop }
}
