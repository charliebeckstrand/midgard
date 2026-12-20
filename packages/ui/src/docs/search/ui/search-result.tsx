import type { LucideIcon } from 'lucide-react'
import { Braces, PanelTop } from 'lucide-react'
import type { MouseEvent } from 'react'
import {
	CommandPaletteDescription,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteText,
} from 'ui/command-palette'
import type { MessageDescriptor } from 'ui/primitives/intl'
import { defineMessages, useIntl } from 'ui/primitives/intl'
import { hasBrowserModifier } from '../../../utilities/modifier-keys.ts'
import { sectionLabel } from '../../app/app-messages.ts'
import { IconTile, SectionIcon } from '../../app/section-icon.tsx'
import type { Matchable } from '../engine/index.ts'
import type { SearchKind } from '../types.ts'
import { useSearch } from './context.ts'
import { findSection } from './entry-place.ts'

// One row of the results of the search: a tinted icon of the kind of the
// entry, its label, and one short line below it.

// The kind of each entry. A screen reader reads it before the section, because
// the icon has no text.
const KIND_LABELS: Readonly<Record<SearchKind, MessageDescriptor>> = defineMessages({
	page: {
		id: 'docs.search.kind.page',
		defaultMessage: 'Page',
		description: 'The kind of a search result that is a page of the docs, such as Button.',
	},
	tab: {
		id: 'docs.search.kind.tab',
		defaultMessage: 'Tab',
		description:
			'The kind of a search result that is a tab of a page of the docs, such as Sorting.',
	},
	component: {
		id: 'docs.search.kind.component',
		defaultMessage: 'API reference',
		description:
			'The kind of a search result that is the API reference of a component: its props and its events.',
	},
})

/** The tint of the icon of each kind other than a page. A page shows the icon of its section. */
const KIND_TINT: Readonly<Record<Exclude<SearchKind, 'page'>, string>> = {
	tab: 'bg-sky-500/12 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300',
	component: 'bg-violet-500/12 text-violet-600 dark:bg-violet-400/15 dark:text-violet-300',
}

/** The icon of each kind other than a page. */
const KIND_ICON: Readonly<Record<Exclude<SearchKind, 'page'>, LucideIcon>> = {
	tab: PanelTop,
	component: Braces,
}

/** The tinted icon of the kind of an entry, or of the section of a page. */
export function ResultIcon({ option }: { option: Matchable }) {
	if (option.kind === 'page') return <SectionIcon section={findSection(option.href)} />

	return <IconTile icon={KIND_ICON[option.kind]} tint={KIND_TINT[option.kind]} />
}

/**
 * The label of an entry. A tab names its page first, as in "Grid › Sorting",
 * so the line below the label of a tab can be the section.
 */
export function ResultLabel({ option }: { option: Matchable }) {
	return <bdi>{option.kind === 'tab' ? (option.place ?? option.label) : option.label}</bdi>
}

/**
 * The line below the label: "API reference" for the API reference of a
 * component, and the section for each other entry. A screen reader reads the
 * kind of a page or a tab before its section, because the icon has no text.
 */
export function ResultSubtitle({ option }: { option: Matchable }) {
	const intl = useIntl()

	if (option.kind === 'component') return intl.formatMessage(KIND_LABELS.component)

	return (
		<>
			<span className="sr-only">{`${intl.formatMessage(KIND_LABELS[option.kind])}, `}</span>
			{sectionLabel(intl, findSection(option.href))}
		</>
	)
}

/** A result of the search, with the key of its option. */
export type SearchOption = Matchable & { id: string }

/** One row of the results: it goes to the entry on a pick. */
export function SearchResult({ option }: { option: SearchOption }) {
	const { pick } = useSearch()

	// A Ctrl, Meta, or Alt click is for the browser, such as a new tab, and the page stays.
	// So it runs no pick, as for an item of the sidebar (`useOffcanvasClose`).
	const pickUnlessBrowser = (event: MouseEvent) => {
		if (!hasBrowserModifier(event)) pick()
	}

	return (
		<CommandPaletteItem href={option.href} onClick={pickUnlessBrowser}>
			<ResultIcon option={option} />
			{/*
			 * A name from the code, such as <Grid />, keeps its order on a
			 * right-to-left page in its own bdi.
			 */}
			<CommandPaletteText>
				<CommandPaletteLabel>
					<ResultLabel option={option} />
				</CommandPaletteLabel>
				<CommandPaletteDescription>
					<ResultSubtitle option={option} />
				</CommandPaletteDescription>
			</CommandPaletteText>
		</CommandPaletteItem>
	)
}
