import pages from 'virtual:docs/pages'
import type { ReactNode } from 'react'
import { useState } from 'react'
import {
	PrefetchPageLinks,
	useLocation,
	useNavigate,
	useOutlet,
	useResolvedPath,
} from 'react-router'
import { defineMessage, useIntl } from 'ui/primitives/intl'
import { Stack } from 'ui/structure/stack'
import { Tab, TabContent, TabContents, TabList, Tabs } from 'ui/tabs'
import { keepDebug } from '../debug/debug.ts'
import { tabName, toSlug } from './names.ts'
import { PageTitle } from './page-title.tsx'

const sectionsMessage = defineMessage({
	id: 'docs.tabs.sections',
	defaultMessage: 'Sections',
	description:
		'The name of the list of tabs at the top of a page of the docs. Each tab shows one part of the page.',
})

/**
 * A path with no slash at the end. The prerender asks for each page with a
 * slash at the end, and a host can add one, so `/grid/sorting/` is the same
 * page as `/grid/sorting`.
 */
function trimSlash(path: string): string {
	return path.replace(/\/$/, '')
}

/**
 * The tabs of a page, in the language of the reader. A page gives `tabs` from
 * its `TABS` constant, which `pnpm intl` reads for the names of the catalog.
 * The first tab is at the path of the page and shows
 * `children`. Each other tab is a route one part down the path, from the
 * folder of its slug, such as `sorting/index.tsx` for `/grid/sorting`. So a
 * reload, a link, and the back button keep the tab, and the build renders each
 * tab to its own HTML file. The code of a tab loads when the reader points at
 * the tab or focuses it.
 */
export function PageTabs({ tabs, children }: { tabs: readonly string[]; children: ReactNode }) {
	const outlet = useOutlet()

	const navigate = useNavigate()

	const page = trimSlash(useResolvedPath('.').pathname)

	const { pathname } = useLocation()

	const [first = '', ...others] = tabs

	const home = toSlug(first)

	// Each tab but the first is a folder. The prerender renders each page, so a
	// tab with no folder, or a folder with no tab, fails the build.
	const slugs = others.map(toSlug).toSorted()

	const link = pages.find((entry) => entry.path === page)

	const folders = link?.tabs ?? []

	if (slugs.join() !== folders.join()) {
		throw new Error(
			`docs: the tabs of ${page} (${slugs.join()}) are not its folders (${folders.join()})`,
		)
	}

	const current = trimSlash(pathname).slice(page.length + 1) || home

	const [intent, setIntent] = useState<string>()

	const intl = useIntl()

	const currentName = tabs.find((tab) => toSlug(tab) === current) ?? first

	return (
		<Tabs
			value={current}
			onValueChange={(tab) => {
				if (tab === null) return

				// A tab keeps `?debug` while the address holds it (`debug/debug.ts`).
				navigate(keepDebug(tab === home ? '.' : tab, window.location.search))
			}}
		>
			<PageTitle page={link?.name ?? page} tab={tabName(intl, current, currentName)} />
			<TabList aria-label={intl.formatMessage(sectionsMessage)}>
				{tabs.map((tab) => {
					const slug = toSlug(tab)

					return (
						<Tab key={tab} value={slug} onPreload={setIntent}>
							{tabName(intl, slug, tab)}
						</Tab>
					)
				})}
			</TabList>
			{intent && intent !== home && <PrefetchPageLinks page={`${page}/${intent}`} />}
			<TabContents animate={false}>
				<TabContent value={current}>
					<Stack gap="xl">{outlet ?? children}</Stack>
				</TabContent>
			</TabContents>
		</Tabs>
	)
}
