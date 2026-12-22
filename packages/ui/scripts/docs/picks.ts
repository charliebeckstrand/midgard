/**
 * The pages of the docs server for an address with picks, such as
 * `/button?variant=outline`. The build renders each page with no address, so
 * its HTML has each field of a playground at its start. For a request with
 * picks, the server renders the page again with them (`page-renderer.ts`).
 * Thus the first paint shows the picks (CONVENTIONS §3.13).
 */

import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { FIELDS_ATTRIBUTE, PICKS_CLASS } from '../../src/docs/kit/picks-marks.ts'
import type { RootMarks } from '../../src/server/root-marks.ts'
import { getOrCompute } from '../../src/utilities/get-or-compute.ts'
import type { Encoding } from './build.ts'
import { bodyCache, compress, fontsKey, marksKey, pageContent } from './build.ts'
import type { PageRenderer } from './page-renderer.ts'
import { within } from './page-renderer.ts'

/** The names of the fields of a playground, in the HTML of its page. */
const FIELDS = new RegExp(`\\s${FIELDS_ATTRIBUTE}="([^"]*)"`)

/**
 * The largest number that the server renders. A component can make one item for
 * each unit of a number, such as a star of a rating. The heap limit of the
 * worker does not stop one very large array, and such an array can use all
 * the memory of the instance.
 */
const MAX_NUMBER = 10_000

/**
 * The longest time that a reader waits for a page with picks, in milliseconds.
 * After it, the reader gets the page of the build. The render continues, and
 * the cache keeps its page for the next request.
 */
const MAX_WAIT = 1000

/** The fields of the playground of each page, by the file, its time, and its size. */
const pageFields = new Map<string, Promise<readonly string[]>>()

/**
 * The picks in the request-target `target` for the page in `file`, as a search
 * such as `?variant=outline`, or an empty string with no picks. Only the names
 * of the fields of the page count, in the order of the fields. Thus an unknown
 * parameter, such as `?debug`, costs no render and no space in the cache. A
 * page with a number past {@link MAX_NUMBER} has no picks here. The reader then
 * gets the page of the build, and the picks show after hydration.
 */
export async function readPagePicks(file: string, target: string): Promise<string> {
	const query = /\?([^#]*)/.exec(target)?.[1]

	if (!query || !file.endsWith('.html')) return ''

	const { mtimeMs, size } = await stat(file)

	const fields = await getOrCompute(pageFields, `${file}:${mtimeMs}:${size}`, async () =>
		(FIELDS.exec(await readFile(file, 'utf8'))?.[1] ?? '').split(' ').filter(Boolean),
	)

	const params = new URLSearchParams(query)

	const picks = new URLSearchParams(
		fields.flatMap((name) => {
			const value = params.get(name)

			return value === null ? [] : [[name, value]]
		}),
	)

	const large = [...picks.values()].some((value) => Math.abs(Number(value)) > MAX_NUMBER)

	return picks.size > 0 && !large ? `?${picks}` : ''
}

/** A key that names `picks` in an entity tag: empty with no picks. */
export function picksKey(picks: string): string {
	return picks && createHash('sha256').update(picks).digest('hex').slice(0, 16)
}

/** A link to a stylesheet that React writes in the head. */
const STYLESHEET = /<link rel="stylesheet"[^>]*>/g

/** The classes of the `class` attributes in `html`. */
function classNames(html: string): Set<string> {
	return new Set(
		[...html.matchAll(/\sclass="([^"]*)"/g)].flatMap(([, list = '']) => list.split(' ')),
	)
}

/**
 * The HTML of the page `built` of the build, with the body of `rendered`, the
 * same page with picks. The build adds the critical CSS, the font files, and
 * the import map to the head of its page, so that head stays. The critical CSS
 * holds only the classes of the page with no picks. Thus, when the picks bring
 * a new class, the head also gets the link of `rendered` to the full stylesheet
 * (`src/docs/app/root.tsx`). The first paint waits for that stylesheet, so a
 * page with no new class does not get the link.
 */
export function withRenderedBody(built: string, rendered: string): string {
	const head = built.slice(0, built.indexOf('<body'))

	const body = rendered.slice(rendered.indexOf('<body'))

	const critical = classNames(built)

	const styled = [...classNames(body)].every((name) => critical.has(name))

	const links = styled ? '' : (rendered.match(STYLESHEET)?.join('') ?? '')

	return head.replace('</head>', () => `${links}</head>`) + body
}

// The bodies of the pages with picks, apart from the bodies of the build
// (`readBody`). Each new text in an address gives a new body. Thus a flood of
// them cannot drop a page of the build from the memory of the server.
const bodies = bodyCache(8 * 2 ** 20)

// The HTML of each render, which is the same for each reader. The font files
// of the first page set cookies, so the next request of a reader has a body of
// its own. A render that was late for the first request is here for the next.
const renders = bodyCache(8 * 2 ** 20)

/**
 * The body of the page in `file` with `picks` ({@link readPagePicks}), for a
 * reader with `marks` and `fonts`, in `encoding`. `root` is the client
 * directory of the build. With no picks, with no `renderer`, or when the
 * renderer gives no page in {@link MAX_WAIT}, the body is `undefined`.
 */
export async function readPicksBody(
	{ root, file, picks }: { root: string; file: string; picks: string },
	renderer: PageRenderer | undefined,
	encoding: Encoding | undefined,
	marks: RootMarks,
	fonts: ReadonlySet<string>,
): Promise<Buffer | undefined> {
	if (!picks || !renderer) return undefined

	const { mtimeMs, size } = await stat(file)

	const page = path.relative(root, path.dirname(file)).split(path.sep).join('/')

	const render = [file, mtimeMs, size, picks].join(':')

	const key = [encoding, marksKey(marks), fontsKey(fonts), render].join(':')

	const body = bodies(key, async () => {
		const rendered = await renders(render, async () => {
			const html = await renderer.renderPage(`/${page}${picks}`)

			// The cache does not keep a render that fails, so the next request tries again.
			if (html === undefined) throw new Error(`docs: no render of /${page}${picks}`)

			return Buffer.from(html)
		})

		const content = pageContent(
			withRenderedBody(await readFile(file, 'utf8'), rendered.toString('utf8')),
			{ classes: [...marks.classes, PICKS_CLASS] },
			fonts,
		)

		return encoding === undefined ? content : compress(content, encoding, 'fast')
	}).catch(() => undefined)

	return within(body, MAX_WAIT)
}
