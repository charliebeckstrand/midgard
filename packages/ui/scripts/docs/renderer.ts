/**
 * The worker process that renders a page of the docs for the docs server
 * (`page-renderer.ts`). It loads the server bundle of the docs build. The path
 * of the bundle is the argument of the process. The worker renders one page
 * before its first message, which tells that it is ready. Then each message is a path with its search, such as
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

const render = (target: string) =>
	handle(
		// The header of the prerender of the build, so the page renders in the same way.
		new Request(new URL(target, 'http://localhost'), {
			headers: { 'X-React-Router-Prerender': 'yes' },
		}),
	)

process.on('message', async (target: string) => {
	const response = await render(target)

	const html = await response.text()

	process.send?.(response.ok && html.length <= MAX_LENGTH ? html : null)
})

// The first render loads and compiles the components that the pages share, and
// it takes many times longer than the next one. Thus no reader waits for it.
const [first = '/'] = build.prerender.filter((page) => page !== '/')

await render(first).then((response) => response.text())

process.send?.('ready')
