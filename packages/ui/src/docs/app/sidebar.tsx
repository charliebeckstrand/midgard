import { ChevronDown } from 'lucide-react'
import { memo, use, useEffect, useMemo, useRef } from 'react'
import { useLocation } from 'react-router'
import { Collapse, CollapsePanel, CollapseTrigger } from 'ui/collapse'
import { cn, dataAttr } from 'ui/core'
import { Flex } from 'ui/flex'
import { Heading } from 'ui/heading'
import { useHydrated } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { IntlMessage, useIntl } from 'ui/primitives/intl'
import { OffcanvasContext } from 'ui/primitives/offcanvas'
import { TouchTarget } from 'ui/primitives/touch-target'
import {
	Sidebar,
	SidebarBody,
	SidebarHeader,
	SidebarItem,
	SidebarLabel,
	SidebarList,
	SidebarSection,
} from 'ui/sidebar'
import { useStoredChoice } from '../../hooks/use-stored-choice.ts'
import type { PageLink } from '../plugin/pages.ts'
import { SearchButton } from '../search/ui/search-button.tsx'
import { appMessages, sectionLabel } from './app-messages.ts'
import { IndexRail } from './index-rail/index-rail.tsx'
import { RAIL_CHOICE, RAIL_RULES } from './index-rail/mode.ts'
import { getInitial, toKey } from './index-rail/model.ts'
import { SectionIcon } from './section-icon.tsx'
import { sectionRules } from './section-marks.ts'
import { useCurrentPage } from './use-current-page.ts'
import { useSectionsOpen } from './use-sections-open.ts'

/** The pages of each section, in the order of `pages`, which the plugin gives by section and then by name. */
export function groupSections(
	pages: readonly PageLink[],
): { section: string; links: PageLink[] }[] {
	return [...new Set(pages.map((page) => page.category))].map((section) => ({
		section,
		links: pages.filter((page) => page.category === section),
	}))
}

// An item is current on its page. The shell gives `UIProvider` the path of the
// matched page, which is the same on each tab of the page. The item reads the
// path from `UIProvider`, so a navigation renders only the two items whose
// match changes. The item carries the key of its letter on the index rail.
const PageItem = memo(function PageItem({ page }: { page: PageLink }) {
	return (
		<SidebarItem
			href={page.path}
			data-rail-mark={toKey({ section: page.category, letter: getInitial(page) })}
		>
			<SidebarLabel>{page.name}</SidebarLabel>
		</SidebarItem>
	)
})

/**
 * Closes the mobile sidebar on each navigation while it shows. An item of the
 * sidebar closes it on a press, but a pick in the search, from its button or
 * from its key, and a move through the history also navigate, also to a tab or
 * a hash of the same page. The copy of the sidebar in the page has no
 * offcanvas, so the hook does nothing there. A hidden copy runs no effect, so
 * a copy that shows again does not close for a navigation while it was hidden.
 */
function useCloseOnNavigation() {
	const offcanvas = use(OffcanvasContext)

	const { key } = useLocation()

	// The key of the location at the last effect, or `undefined` while the copy is hidden.
	const shown = useRef<string | undefined>(undefined)

	useEffect(
		() => () => {
			shown.current = undefined
		},
		[],
	)

	useEffect(() => {
		if (shown.current !== undefined && shown.current !== key) offcanvas?.close()

		shown.current = key
	}, [offcanvas, key])
}

/** No section shows its letters on the rail when the reader chooses "Icons". */
const noLetters = () => false

/**
 * The sidebar of the docs: the button of the search, the pages of each
 * section, and the index rail. The reader chooses the whole rail, the icons
 * of the sections only, or no rail in the settings (`RAIL_CHOICE`). The title of a section opens and closes the
 * section ({@link useSectionsOpen}). The shell renders again on each change of
 * the router state, and the props do not change, so the sidebar memoizes. It
 * renders again on a navigation, because the current page opens its section.
 */
export const DocsSidebar = memo(function DocsSidebar({ pages }: { pages: readonly PageLink[] }) {
	const bodyRef = useRef<HTMLDivElement>(null)

	const intl = useIntl()

	useCloseOnNavigation()

	const sections = useMemo(() => groupSections(pages), [pages])

	const folders = useMemo(() => sections.map(({ section }) => section), [sections])

	const { current, isOpen, isLive, setOpen } = useSectionsOpen(folders, useCurrentPage(pages))

	const [railMode] = useStoredChoice(RAIL_CHOICE)

	// The render after hydration applies the stored choice of the rail, so the root class no longer decides.
	const railLive = useHydrated()

	return (
		<Sidebar aria-label={intl.formatMessage(appMessages.pages)}>
			{/* Hides each section that the root marks as closed, until the stored state applies. */}
			<style>{sectionRules(folders) + RAIL_RULES}</style>
			<SidebarHeader>
				<Heading level={2}>
					<IntlMessage message={appMessages.docs} />
				</Heading>
			</SidebarHeader>
			<SearchButton />
			{/* The rail is in the padding at the end of the sidebar. With no rail, the body keeps the padding. */}
			<Flex
				align="stretch"
				gap="sm"
				className={cn('min-h-0 flex-1', railMode !== 'none' && '-me-4')}
			>
				<SidebarBody ref={bodyRef} className="min-w-0">
					{sections.map(({ section, links }) => {
						const label = sectionLabel(intl, section)

						// The closed list stays in the DOM: an open does not mount each item again.
						return (
							<SidebarSection
								key={section}
								data-docs-section={section}
								data-docs-live={dataAttr(isLive(section))}
								data-docs-current={dataAttr(section === current)}
							>
								<Collapse
									mount="always"
									open={isOpen(section)}
									onOpenChange={(open) => setOpen(section, open)}
								>
									{/*
									 * The muted tone is 4.4:1 on the gray of the sidebar, under the 4.5:1 of small text.
									 * The title has no start padding, so the tile of the icon lines up with the fill of an item.
									 */}
									{/* A closed section shows no page, so its title carries its mark of the index rail. */}
									<CollapseTrigger
										data-rail-mark={isOpen(section) ? undefined : section}
										className="density-pe-ring-[1.5,2,2.5] relative mb-1 flex w-full items-center py-1 rounded-lg text-sm text-zinc-600 uppercase tracking-wide hover:text-zinc-950 focus-visible:-outline-offset-2 aria-expanded:text-zinc-600 dark:text-zinc-400 dark:aria-expanded:text-zinc-400 dark:hover:text-white"
									>
										<TouchTarget>
											<Flex as="span" align="center" gap="sm" className="min-w-0">
												<SectionIcon section={section} />
												{label}
												<Icon
													icon={ChevronDown}
													// Closed, the chevron points to the end of the line.
													className="size-4 shrink-0 -rotate-90 transition-transform in-aria-expanded:rotate-0 motion-reduce:transition-none rtl:rotate-90 rtl:in-aria-expanded:rotate-0"
												/>
											</Flex>
										</TouchTarget>
									</CollapseTrigger>
									<CollapsePanel>
										<SidebarList aria-label={label}>
											{links.map((page) => (
												<PageItem key={page.path} page={page} />
											))}
										</SidebarList>
									</CollapsePanel>
								</Collapse>
							</SidebarSection>
						)
					})}
				</SidebarBody>
				{railMode !== 'none' && (
					<IndexRail
						sections={sections}
						isOpen={railMode === 'icons' ? noLetters : isOpen}
						bodyRef={bodyRef}
						live={railLive}
					/>
				)}
			</Flex>
		</Sidebar>
	)
})
