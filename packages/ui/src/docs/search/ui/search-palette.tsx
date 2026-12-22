import entries from 'virtual:docs/search'
import { use, useCallback, useEffect, useMemo, useState } from 'react'
import { UNSAFE_NavigationContext } from 'react-router'
import {
	CommandPalette,
	CommandPaletteItems,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { useTimeout } from 'ui/hooks'
import type { IntlShape } from 'ui/primitives/intl'
import { defineMessage, useIntl } from 'ui/primitives/intl'
import { getOrCompute } from '../../../utilities/get-or-compute.ts'
import { PagePreload } from '../../app/page-preload.tsx'
import { componentOfHash, toApiId } from '../../kit/anchors.ts'
import { useIdle } from '../../kit/use-idle.ts'
import type { SearchIndex } from '../engine/index.ts'
import { createSearchIndex, findMember } from '../engine/index.ts'
import { placeEntry } from './entry-place.ts'
import type { SearchOption } from './search-result.tsx'
import { SearchResult } from './search-result.tsx'

// The palette of the search, with the entries in it. The shell loads this
// module in idle time after the hydration (`search-provider.tsx`), so the
// entries do not delay the first paint, and the first open does not wait for
// them.

const placeholderMessage = defineMessage({
	id: 'docs.search.placeholder',
	defaultMessage: 'Search',
	description:
		'The placeholder of the search field of the docs, and its name. Props and events are the inputs of a component.',
})

const options: readonly SearchOption[] = entries.map((entry, index) => ({
	...entry,
	id: `search-${index}`,
}))

/**
 * The count of the first results whose pages the palette loads. The results
 * go best first, so the pick of the reader is usually among them. Several of
 * them often name the same page, so the load is small.
 */
const PREFETCH_COUNT = 3

/**
 * The time in ms that the query must stay the same before the load starts, so
 * that each keystroke does not start a load.
 */
export const PREFETCH_SETTLE = 300

/**
 * Loads the code of the pages of the first results, as a `RouterLink` does on
 * a hover. A pick then does not wait for the network. An empty query has no
 * results, so it loads nothing. The `href` of a result does not hold the
 * basename of the docs build, so the load adds it, as `RouterLink` does.
 */
function PrefetchResults({ matches }: { matches: readonly SearchOption[] }) {
	const basename = use(UNSAFE_NavigationContext)?.basename ?? '/'

	const [pages, setPages] = useState<readonly string[]>([])

	const timeout = useTimeout()

	useEffect(() => {
		const next = [
			...new Set(
				matches.slice(0, PREFETCH_COUNT).map((option) => option.href.split('#')[0] ?? option.href),
			),
		]

		timeout.set(() => setPages(next), PREFETCH_SETTLE)
	}, [matches, timeout])

	return pages.map((page) => (
		<PagePreload key={page} page={`${basename.replace(/\/+$/, '')}${page}`} />
	))
}

/**
 * The option with a link to the row of its prop or its event, when a word of
 * `query` is the name of one: `button variant` goes to the `variant` row of
 * `<Button />`. Any other option keeps its link.
 */
function toMemberLink(option: SearchOption, query: string): SearchOption {
	const member = findMember(option, query)

	const [path, hash = ''] = option.href.split('#')

	const component = componentOfHash(`#${hash}`)

	if (member === undefined || component === undefined) return option

	return { ...option, href: `${path}#${toApiId(component, member)}` }
}

/**
 * The index of each intl. The dialog removes the results on a close, so
 * without this map each open makes the index again.
 */
const indexByIntl = new WeakMap<IntlShape, SearchIndex<SearchOption>>()

/**
 * The index of the options for `intl`. The query matches the place of an entry
 * too (`entry-place.ts`). A page keeps its name from the code, and the query
 * also matches its common name, such as "Date picker" for DatePicker.
 */
function readIndex(intl: IntlShape): SearchIndex<SearchOption> {
	return getOrCompute(indexByIntl, intl, () =>
		createSearchIndex(options.map((option) => placeEntry(intl, option))),
	)
}

function Results() {
	const query = useCommandPaletteDeferredQuery()

	const intl = useIntl()

	// An empty query has no results, so the open does not wait for the index. The
	// index comes in idle time. A query that comes first makes it at once.
	useIdle(useCallback(() => readIndex(intl), [intl]))

	const matches = useMemo(() => {
		if (query === '') return []

		const found = readIndex(intl).search(query)

		return found.map((option) => toMemberLink(option, query))
	}, [intl, query])

	return (
		<>
			<PrefetchResults matches={matches} />
			{/*
			 * The dialog body is the scroller of the list. It grows with the rows, up
			 * to the cap of the panel in the viewport, and then scrolls. With no
			 * match, such as for an empty query, the body hides, and the palette is
			 * only the search field.
			 */}
			<CommandPaletteItems items={matches} getKey={(option) => option.id}>
				{(option) => <SearchResult option={option} />}
			</CommandPaletteItems>
		</>
	)
}

/**
 * The search of the docs: a command palette over each page, tab, and API
 * reference of a component. A prop or an event finds the API reference of its
 * component. A pick goes to the page of the entry and to its
 * anchor. `⌘K`, or `Ctrl+K` elsewhere, opens it and closes it.
 */
export function SearchPalette({
	open,
	onOpenChange,
	query,
	onQueryChange,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The text in the search field. The palette clears it through `onOpenChange` on a close. */
	query: string
	onQueryChange: (query: string) => void
}) {
	const intl = useIntl()

	return (
		<CommandPalette
			open={open}
			onOpenChange={onOpenChange}
			query={query}
			onQueryChange={onQueryChange}
			placeholder={intl.formatMessage(placeholderMessage)}
		>
			<Results />
		</CommandPalette>
	)
}
