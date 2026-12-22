import pages from 'virtual:docs/pages'
import type { ReactNode } from 'react'
import { startTransition, useEffect, useRef, useState } from 'react'
import { Links, Meta, Outlet, Scripts, useLocation, useNavigate } from 'react-router'
import { loadShiki } from 'ui/code'
import { announce } from 'ui/core'
import { Heading } from 'ui/heading'
import { SidebarLayout } from 'ui/layouts'
import { defineMessage, useIntl } from 'ui/primitives/intl'
import { AppearanceProvider } from 'ui/providers/appearance'
import { LocaleProvider } from 'ui/providers/locale'
import { UIProvider } from 'ui/providers/ui'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { noop } from '../../utilities/noop.ts'
import { PageTitle } from '../kit/page-title.tsx'
import { useIdle } from '../kit/use-idle.ts'
import { useRenderedSearch } from '../kit/use-rendered-search.ts'
import { SearchIconButton } from '../search/ui/search-button.tsx'
import { DocsSearch, SearchPaletteHost } from '../search/ui/search-provider.tsx'
import appCss from './app.css?url'
import { NavigateContext, PageOpenContext } from './context.ts'
import icon from './icon.svg?no-inline'
import { PageError } from './page-error.tsx'
import { RouterLink } from './router-link.tsx'
import { DocsSettings } from './settings.tsx'
import { DocsSidebar } from './sidebar.tsx'
import { SidebarToggle } from './sidebar-toggle.tsx'
import { StaleBuildScript } from './stale-build.tsx'
import { useMatchedPage } from './use-matched-page.ts'
import { useNavigationScroll } from './use-navigation-scroll.ts'
import { usePageOpen } from './use-page-open.ts'

/** The locale of the docs. The docs are in English only. */
const LOCALE = 'en'

/**
 * The document of each page. The docs server writes the
 * stored settings of the reader on the root element of each page
 * (`scripts/docs/server.ts`), so its classes differ from the markup of React.
 */
export function Layout({ children }: { children: ReactNode }) {
	return (
		<html lang={LOCALE} className="antialiased" suppressHydrationWarning>
			<head>
				<meta charSet="UTF-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1.0" />
				<link rel="icon" type="image/svg+xml" href={icon} />
				<StaleBuildScript />
				<Meta />
				<Links />
			</head>
			<body className="bg-white text-zinc-950 lg:bg-zinc-100 dark:bg-zinc-950 dark:text-white">
				<AppearanceProvider>
					{children}
					<Scripts />
				</AppearanceProvider>
			</body>
		</html>
	)
}

// The full stylesheet. Each prerendered page links its own critical CSS, so
// the full sheet loads after hydration and does not delay the first paint.
// React holds a commit until each new stylesheet in it is ready. The sheet
// thus comes in a transition: in an urgent update, it would hold each urgent
// commit of the page until the sheet loads. A navigation is a transition, so
// React holds the next page until the sheet is ready. The dev server has no
// critical CSS, so the sheet loads at once. The critical CSS holds only
// the classes of a page with no picks. Thus the render of a page with picks on
// the server links the full sheet. The docs server keeps that link only when
// the picks bring a new class (`scripts/docs/picks.ts`), so the hydration does
// not wait for the sheet.
function Stylesheet() {
	const search = useRenderedSearch()

	const [load, setLoad] = useState(import.meta.env.DEV || (import.meta.env.SSR && search !== ''))

	useEffect(() => startTransition(() => setLoad(true)), [])

	return load ? <link rel="stylesheet" href={appCss} precedence="default" /> : null
}

// Shiki loads its grammar and theme in idle time, so the first "Show code"
// of a playground does not wait for them.
function warmShiki() {
	loadShiki().catch(noop)
}

// The actions of the header. They take no props, so the shell gives the same
// element at each render, and React does not render them again.
const ACTIONS = (
	<>
		<SearchIconButton />
		<DocsSettings />
	</>
)

// The title and the heading of a path that has no page.
const notFoundMessage = defineMessage({
	id: 'docs.notFound.title',
	defaultMessage: 'Page not found',
	description:
		'The title and the heading of the page that shows for a path that has no page of the docs.',
})

/**
 * The shell of the docs: the sidebar, the header with the name of the page, and the page.
 *
 * The shell gives each page a fixed locale, so the server render and the
 * hydration render format each value the same way.
 */
export default function App() {
	const navigate = useNavigate()

	const open = usePageOpen()

	return (
		<NavigateContext value={navigate}>
			<PageOpenContext value={open}>
				<LocaleProvider locale={LOCALE}>
					<Shell />
				</LocaleProvider>
			</PageOpenContext>
		</NavigateContext>
	)
}

// The content of the shell. It reads the intl of the locale provider of the
// shell, so it is a component under that provider.
function Shell() {
	const { pathname } = useLocation()

	const intl = useIntl()

	const page = useMatchedPage()

	// A path with no page, such as `/button/foo`, takes the title of the
	// not-found page.
	const title = page?.name ?? intl.formatMessage(notFoundMessage)

	useIdle(warmShiki)

	// The path of the page, the same for each of its tabs.
	const path = page?.path ?? pathname

	useNavigationScroll(path)

	// A move to a new page changes the title and the content, but the focus stays
	// on the link in the sidebar, so nothing tells a screen reader that the page
	// changed. A polite message gives the title of the new page. The first page
	// and a change of the tab or the hash give no message: the reader asked for
	// the first page, and a tab announces itself.
	const announcedPath = useRef(path)

	useEffect(() => {
		if (announcedPath.current === path) return

		announcedPath.current = path

		announce(title)
	}, [path, title])

	return (
		// The links match the path of the page, so the item of a page is current
		// on each tab of the page, and no item is current on the not-found page.
		<UIProvider link={RouterLink} pathname={path}>
			{/* A page with tabs puts the name of the tab in the title (`PageTabs`). */}
			{!page?.tabs.length && <PageTitle page={title} />}
			<Stylesheet />
			<DocsSearch>
				<SidebarLayout
					stickyHeader
					actions={ACTIONS}
					sidebar={<DocsSidebar pages={pages} />}
					header={
						<Flex align="center" gap="md">
							<SidebarToggle />
							<Heading>{title}</Heading>
						</Flex>
					}
				>
					<SearchPaletteHost />
					{/* The element of the hash is the initial scroll target of the page. Each
					    browser goes to the hash at a new load. On a reload, Firefox and Safari
					    go to the hash, and Chromium goes to this target. A Chromium with no
					    `scroll-initial-target` keeps the page at the top
					    (`useNavigationScroll`). */}
					<Stack gap="xl" className="**:target:[scroll-initial-target:nearest]">
						<Outlet />
					</Stack>
				</SidebarLayout>
			</DocsSearch>
		</UIProvider>
	)
}

/**
 * Shows in place of the shell when the shell fails to render, in the main
 * landmark. An error in a page stays in the error boundary of the pages
 * (`routes/page.tsx`).
 */
export function ErrorBoundary() {
	return (
		<main>
			<PageError level={1} />
		</main>
	)
}
