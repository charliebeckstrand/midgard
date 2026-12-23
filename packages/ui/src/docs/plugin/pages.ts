import { globSync } from 'node:fs'
import path from 'node:path'
import { normalizePath } from 'vite'
import { capitalizeFirst } from '../../utilities/capitalize-first.ts'
import { toSlug } from '../kit/names.ts'
import { LOCALE } from './api.ts'
import { readPageFolder } from './page-model.ts'

/** A page of the docs, as the sidebar and the header show it. */
export type PageLink = {
	/** The path of the page, such as `/button` or `/modules/grid`. */
	path: string
	/** The name of the page, such as `Button` or `Grid`. */
	name: string
	/** The folder of the page in `pages/`, which is its section of the sidebar, such as `components`. */
	category: string
	/** The folder name of each tab of the page that has a path of its own, such as `sorting`, in name order. */
	tabs: string[]
}

/** A page of the docs, as the routes and the page smoke test read it. */
export type Page = PageLink & {
	/** The folder of the page, relative to `pages/`, such as `modules/grid`. */
	folder: string
	/** The barrel of its API reference, such as `components/button`. */
	barrel: string | undefined
	/** The name of its first tab, which is at the path of the page. */
	home: string | undefined
}

/**
 * The folder of a page and the folder of each of its tabs, relative to
 * `pages/`, such as `modules/grid` and `modules/grid/sorting`. Each folder
 * holds the `page.ts` of one route.
 */
export function routeFolders(page: Page): string[] {
	return [page.folder, ...page.tabs.map((tab) => `${page.folder}/${tab}`)]
}

// The folder of the components. Its pages have no folder in their path.
const COMPONENTS = 'components'

/** The name of the page in `folder`: `date-picker` gives `DatePicker`. */
function toName(folder: string): string {
	return folder.split('-').map(capitalizeFirst).join('')
}

/** The folder of each `page.ts` that `pattern` finds in `pages`, in name order. */
function findFolders(pages: string, pattern: string): string[] {
	return globSync(`${pattern}/page.ts`, { cwd: pages })
		.map((file) => normalizePath(path.dirname(file)))
		.toSorted()
}

/** Reads the page in `folder`. It throws when the tabs of the page are not its folders. */
async function readPage(pages: string, folder: string): Promise<Page> {
	const [category = '', name = ''] = folder.split('/')

	const { source, barrel } = await readPageFolder(pages, folder)

	const [home, ...others] = source.tabs ?? []

	const tabs = findFolders(pages, `${folder}/*`).map((tab) => path.basename(tab))

	const slugs = others.map(toSlug).toSorted()

	if (slugs.join() !== tabs.join()) {
		throw new Error(`docs: the tabs of ${folder} (${slugs}) are not its folders (${tabs})`)
	}

	return {
		path: category === COMPONENTS ? `/${name}` : `/${folder}`,
		name: source.name ?? toName(name),
		category,
		tabs,
		folder,
		barrel,
		home,
	}
}

/**
 * Finds the pages in `pages/` of the docs at `docs`. A page is the
 * `page.ts` of a folder in a section folder, such as
 * `pages/components/button/page.ts`. A component page is at `/<name>`, and
 * another page is at `/<section>/<name>`. The `page.ts` of a folder in a
 * page folder is a tab of the page, one more part down the path.
 */
export async function findPages(docs: string): Promise<Page[]> {
	const pages = path.join(docs, 'pages')

	const found = await Promise.all(
		findFolders(pages, '*/*').map((folder) => readPage(pages, folder)),
	)

	return found.toSorted(
		// The components first, and then each other section in name order.
		(a, b) =>
			Number(a.category !== COMPONENTS) - Number(b.category !== COMPONENTS) ||
			a.category.localeCompare(b.category, LOCALE) ||
			a.name.localeCompare(b.name, LOCALE),
	)
}
