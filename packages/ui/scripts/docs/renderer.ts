/**
 * The worker process that renders a page of the docs for the docs server
 * (`page-renderer.ts`). It loads the server bundle of the docs build. The path
 * of the bundle is the argument of the process. The first message tells that the bundle
 * is ready. Then each message is a path with its search, such as
 * `/button?variant=outline`. The answer is the HTML of the page, or `null` when
 * the page does not render or is too large. The process ends with the server.
 */

import { pathToFileURL } from 'node:url'
import type { ServerBuild } from 'react-router'
import { createRequestHandler } from 'react-router'

/**
 * The most characters of a page that the server gets. A component with a large
 * number of items gives a page that does not fit in the memory of the server.
 * The limit is more than each page of the build has.
 */
const MAX_LENGTH = 4_000_000

const [, , bundle = ''] = process.argv

const build: ServerBuild = await import(pathToFileURL(bundle).href)

const handle = createRequestHandler(build, 'production')

process.on('message', async (target: string) => {
	const response = await handle(
		// The header of the prerender of the build, so the page renders in the same way.
		new Request(new URL(target, 'http://localhost'), {
			headers: { 'X-React-Router-Prerender': 'yes' },
		}),
	)

	const html = await response.text()

	process.send?.(response.ok && html.length <= MAX_LENGTH ? html : null)
})

process.send?.('ready')
