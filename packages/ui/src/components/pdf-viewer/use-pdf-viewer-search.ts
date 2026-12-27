'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Color } from '../../core/recipe/colors'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { useStableEvent } from '../../hooks/use-stable-event'
import { getOrCompute } from '../../utilities/get-or-compute'
import { resolveOption } from '../../utilities/resolve-option'
import { scrollWithin } from '../../utilities/scroll-within'
import type {
	PdfViewerHighlightUnit,
	PdfViewerPage,
	PdfViewerSearchHighlightOptions,
	PdfViewerSearchOptions,
	PdfViewerTextItem,
} from './types'
import { fold, usePdfViewerDocumentPages } from './use-pdf-viewer-document-pages'
import type { PdfViewerTextSpan } from './use-pdf-viewer-span-rects'

/** The options of a search that `search` turns on with no object. */
const SEARCH_DEFAULTS: Required<PdfViewerSearchOptions> = { highlight: true, navigate: true }

/** The paint of the matches when `highlight` names no color. */
const HIGHLIGHT_DEFAULTS: Required<PdfViewerSearchHighlightOptions> = { color: 'amber' }

/**
 * The folded text of one page, and where each run of the data sits in it. A page that takes its
 * text from the document has no run of the data.
 * @internal
 */
export type PdfViewerPageText = {
	page: number
	/** The folded runs of the page, joined with a space. */
	text: string
	/** The index in `data` of each run, in the order of {@link PdfViewerPageText.text}. */
	items: number[]
	/** The offset in {@link PdfViewerPageText.text} where each run starts. */
	starts: number[]
	/** The offset in {@link PdfViewerPageText.text} where each run ends. */
	ends: number[]
}

/**
 * One match of a query: its page, its place in the folded text of the page, and the index in
 * `data` of each run that it touches. A match in the text of the document touches no run of `data`.
 * @internal
 */
export type PdfViewerTextMatch = PdfViewerTextSpan & { page: number; items: number[] }

/**
 * Builds the text of each page from the OCR data, in page order.
 *
 * @remarks The runs of a page keep the order of `data`, because that is the reading order
 * that the OCR engine gives. A run with no text after the fold takes no place.
 * @internal
 */
export function indexText(data: readonly PdfViewerTextItem[]): PdfViewerPageText[] {
	const pages = new Map<number, PdfViewerPageText>()

	data.forEach((item, index) => {
		const text = fold(item.text)

		if (!text) return

		const page = getOrCompute(pages, item.page, (key) => ({
			page: key,
			text: '',
			items: [],
			starts: [],
			ends: [],
		}))

		if (page.text) page.text += ' '

		page.items.push(index)

		page.starts.push(page.text.length)

		page.text += text

		page.ends.push(page.text.length)
	})

	return [...pages.values()].sort((a, b) => a.page - b.page)
}

/**
 * Finds each match of `query` in the indexed text, in page order and then in reading order.
 *
 * @remarks The matches do not overlap: the next one starts after the end of the last one, as
 * the find of a browser does. An empty query matches nothing.
 * @internal
 */
export function matchText(pages: readonly PdfViewerPageText[], query: string) {
	const needle = fold(query)

	const matches: PdfViewerTextMatch[] = []

	if (!needle) return matches

	for (const { page, text, items, starts, ends } of pages) {
		// The runs are in offset order, and so are the matches, so one cursor serves the page.
		let run = 0

		let at = text.indexOf(needle)

		while (at !== -1) {
			const end = at + needle.length

			while ((ends[run] ?? Number.POSITIVE_INFINITY) <= at) run++

			const touched: number[] = []

			for (let next = run; next < items.length && (starts[next] ?? end) < end; next++) {
				touched.push(items[next] as number)
			}

			matches.push({ page, start: at, end, items: touched })

			at = text.indexOf(needle, end)
		}
	}

	return matches
}

/**
 * Whether the viewer offers the search: there is `data` with a run or a `src` to read, and
 * `search` is not `false`.
 *
 * @remarks One rule for the two places that ask: the search, and the thumbnail rail, which
 * reads no search state.
 * @internal
 */
export function isSearchOffered(
	data: readonly PdfViewerTextItem[] | undefined,
	src: string | undefined,
	search: boolean | PdfViewerSearchOptions | undefined,
) {
	return search !== false && (!!data?.length || !!src)
}

/**
 * The index of the current match, or `null` when there is none.
 *
 * @remarks With no step, it is the first match on or after the anchor page, else the first
 * match. That match can be on a page that is left to read. The search then waits for it, and
 * turns to no other match.
 * @internal
 */
function currentMatch(
	matches: readonly PdfViewerTextMatch[],
	{ anchor, index }: SearchState,
	reading: boolean,
): number | null {
	const total = matches.length

	const wanted = index ?? matches.findIndex((match) => match.page >= anchor)

	if (wanted >= 0 && wanted < total) return wanted

	if (reading || total === 0) return null

	return index === null ? 0 : index % total
}

/**
 * The text of each page that the search can match, in page order.
 *
 * @remarks The OCR text of a page wins over the text that the document holds. The list stops
 * before `unread`, also where a later page has OCR text, so more pages only add to its end.
 * @internal
 */
function searchPages(
	ocr: readonly PdfViewerPageText[],
	texts: ReadonlyMap<number, string>,
	unread: number | null,
): PdfViewerPageText[] {
	const pages = [...ocr]

	const ocrPages = new Set(ocr.map(({ page }) => page))

	for (const [page, text] of texts) {
		if (text && !ocrPages.has(page)) pages.push({ page, text, items: [], starts: [], ends: [] })
	}

	return pages
		.filter(({ page }) => unread === null || page < unread)
		.sort((a, b) => a.page - b.page)
}

/**
 * Inputs to {@link usePdfViewerSearch}: the search half of {@link PdfViewerProps}, plus the
 * things that the search needs from the document under it.
 *
 * @remarks The document half arrives as arguments, for the reason that
 * {@link PdfViewerHighlightsOptions} gives: a proof of the search then needs no mounted
 * viewer.
 * @internal
 */
export type PdfViewerSearchInput = {
	data?: readonly PdfViewerTextItem[]
	search?: boolean | PdfViewerSearchOptions
	highlightUnit?: PdfViewerHighlightUnit
	/** The `src` that the viewer loads, or `undefined` when the consumer gives `pages`. */
	src?: string
	/** The number of pages of the open `src` document, or `0` while it loads. */
	pageCount?: number
	/** The current page, or `undefined` while the document has none. */
	activePage: PdfViewerPage | undefined
	/** The current page, 1-based. A new query starts at its matches. */
	safePage: number
	/** Turns to the page of the current match. */
	goToPage: (page: number) => void
	/**
	 * Brings the page of the current match into view, where a reveal then scrolls to the match. A
	 * search that marks no match has no reveal, and calls `goToPage`.
	 * @defaultValue `goToPage`
	 */
	showPage?: (page: number) => void
	/** Ends the scroll to the current page, before the reveal scrolls to a match on it. */
	settlePage?: (node: Element) => void
	/** Whether the pages stack in one scroll, so that the reader can scroll to the page of a match. */
	continuous?: boolean
}

/** The state of the search, provided through {@link PdfViewerSearchContext}. @internal */
export type PdfViewerSearchResult = {
	/** True when the toolbar offers the search. See {@link isSearchOffered}. */
	offered: boolean
	query: string
	setQuery: (query: string) => void
	/** True while the search still reads the text of the document. More matches can come. */
	reading: boolean
	/** True when no page has text, such as in a scan with no `data`. */
	textless: boolean
	/** The number of matches in the whole document, or in the pages read so far. */
	total: number
	/**
	 * The 0-based index of the current match. It is `null` with no match, and while the search
	 * still reads the pages that can hold it.
	 */
	current: number | null
	/**
	 * Scrolls the current match in `layer` into view, once for each match. The layer of matches
	 * calls it after each of its renders.
	 */
	reveal: (layer: HTMLElement | null) => void
	next: () => void
	previous: () => void
	/**
	 * The matches that the pages mark, in the order of the document. Empty when `highlight` is
	 * `false`. See {@link usePdfViewerSearchHits}.
	 */
	marked: readonly PdfViewerTextMatch[]
	/** The OCR runs that a match names by index, and the unit of their boxes. */
	data: readonly PdfViewerTextItem[] | undefined
	highlightUnit: PdfViewerHighlightUnit
	/** The number of matches on each page that has one, for the marks of the thumbnail rail. */
	pageMatches: ReadonlyMap<number, number>
	color: Color
}

/** The query of the reader, the page where they typed it, and the match they stepped to. @internal */
type SearchState = {
	query: string
	/**
	 * Counts the changes of the query and the steps. Each one is a new request of the reader to
	 * see the current match, also when the current match is the same match again.
	 */
	seq: number
	/** The page on screen when the query changed. The first match on or after it is current. */
	anchor: number
	/** The match that a step chose, or `null` until a step. */
	index: number | null
}

/** The matches of a search that marks none. One identity, so the pages measure nothing again. */
const NO_MATCHES: PdfViewerTextMatch[] = []

const IDLE: SearchState = { query: '', seq: 0, anchor: 1, index: null }

/**
 * Resolves the search of the viewer: the matches of the query in the OCR data and in the text
 * of the `src` document, the current match, and the page turn that follows it.
 *
 * @returns The {@link PdfViewerSearchResult} that the toolbar control and the pages render from.
 * @remarks The index of the text is built only while a query is there, and again only when
 * `data` changes identity. A consumer that loads its OCR data once therefore folds it once for
 * each query that the reader starts.
 *
 * A new query makes the first match on or after the page on screen current, as the find of a
 * browser does. A step then moves through the matches of the whole document, and wraps at
 * each end.
 * @internal
 */
export function usePdfViewerSearch({
	data,
	search,
	highlightUnit = 'fraction',
	src,
	pageCount = 0,
	activePage,
	safePage,
	goToPage,
	showPage = goToPage,
	settlePage,
	continuous = false,
}: PdfViewerSearchInput): PdfViewerSearchResult {
	const offered = isSearchOffered(data, src, search)

	// A search that is off is not offered, so its options have no effect.
	const { highlight: highlightOption, navigate } =
		resolveOption(search ?? true, SEARCH_DEFAULTS) ?? SEARCH_DEFAULTS

	const highlight = resolveOption(highlightOption, HIGHLIGHT_DEFAULTS)

	// A boolean, because the options can be a new object in each render.
	const marks = !!highlight

	const color = highlight?.color ?? HIGHLIGHT_DEFAULTS.color

	const [state, setState] = useState<SearchState>(IDLE)

	const query = offered ? state.query : ''

	const searching = query !== ''

	const ocr = useMemo(() => (searching && data ? indexText(data) : []), [searching, data])

	const ocrPages = useMemo(() => new Set(ocr.map(({ page }) => page)), [ocr])

	const { texts, unread } = usePdfViewerDocumentPages({ src, pageCount, searching, ocrPages })

	const reading = searching && unread !== null

	const pages = useMemo(() => searchPages(ocr, texts, unread), [ocr, texts, unread])

	const matches = useMemo(() => matchText(pages, query), [pages, query])

	const total = matches.length

	// One map for each query, not one scan for each tile: the rail has a tile for each page.
	const pageMatches = useMemo(() => {
		const counts = new Map<number, number>()

		for (const match of matches) counts.set(match.page, (counts.get(match.page) ?? 0) + 1)

		return counts
	}, [matches])

	const current = currentMatch(matches, state, reading)

	const target = current === null ? undefined : matches[current]

	const targetPage = target?.page

	/*
	 * The request of the reader and the place of the current match. A step or a query is a new
	 * request, so a step to the only match turns to it again. A change of `data` that moves the
	 * current match is a new place, so the viewer follows it. A new `data` array with the same
	 * text is neither, and does nothing. A match in the text of the document has no run, so its
	 * place is its start, in that document.
	 */
	const currentKey = target
		? [state.seq, src, target.page, target.items.join(',') || `@${target.start}`].join(':')
		: null

	// A stable event, so the field reads the page of the newest render and keeps one handler.
	const setQuery = useStableEvent((next: string) => {
		setState((prev) => ({ query: next, seq: prev.seq + 1, anchor: safePage, index: null }))
	})

	const step = useStableEvent((by: number) => {
		// A step wraps at each end of the document, so it waits until the search has read each page.
		if (current === null || reading) return

		setState((prev) => ({ ...prev, seq: prev.seq + 1, index: (current + by + total) % total }))
	})

	const next = useStableEvent(() => step(1))

	const previous = useStableEvent(() => step(-1))

	/*
	 * The reveal latch: the key of the last match that scrolled into view.
	 *
	 * It is here, not in the layer, for the reason that the highlight overlay keeps its latch in
	 * its hook. The layer unmounts on a page with no match. A latch in the layer would go with
	 * it, and a return to the page of the current match would scroll to the match again.
	 */
	const revealedRef = useRef<string | null>(null)

	/*
	 * Turns to the page of the current match, once for each match.
	 *
	 * Latched on the key of the current match, for the reason that the highlight overlay latches
	 * on its id: the reader can turn away from the page of a match, and a render must not turn
	 * them back. A step or a new query changes the key, so it turns again. A document with no
	 * pages yet shows no page, so the latch waits for the pages.
	 */
	const navigatedRef = useRef<string | null>(null)

	const loaded = activePage !== undefined

	useEffect(() => {
		if (!loaded || currentKey === null || targetPage === undefined) return

		if (navigatedRef.current === currentKey) return

		navigatedRef.current = currentKey

		// In a continuous scroll, the reveal has scrolled to a match on a page near the view already.
		if (targetPage === safePage || revealedRef.current === currentKey) return

		if (navigate) (marks ? showPage : goToPage)(targetPage)
		// The reader can scroll to the page of the match later, and the reveal must not scroll then.
		else if (continuous) revealedRef.current = currentKey
	}, [navigate, marks, continuous, loaded, currentKey, targetPage, safePage, goToPage, showPage])

	const readReducedMotion = usePrefersReducedMotionReader()

	const reveal = useCallback(
		(layer: HTMLElement | null) => {
			if (currentKey === null || revealedRef.current === currentKey) return

			const node = layer?.querySelector<HTMLElement>('[data-current]')

			// No box of the current match on this page yet: keep the latch for the page that has it.
			if (!node || node.getClientRects().length === 0) return

			// A continuous scroll also draws the pages near the current one, and a search that does not
			// navigate must not scroll to them.
			if (!navigate && targetPage !== safePage) return

			revealedRef.current = currentKey

			settlePage?.(node)

			// scrollWithin, not scrollIntoView, for the reason the highlight reveal gives: the
			// viewer can sit inside a drawer.
			scrollWithin(node, {
				block: 'nearest',
				inline: 'nearest',
				behavior: readReducedMotion() ? 'auto' : 'smooth',
			})
		},
		[currentKey, navigate, targetPage, safePage, settlePage, readReducedMotion],
	)

	return {
		offered,
		query,
		setQuery,
		reading,
		textless: searching && !reading && pages.length === 0,
		total,
		current,
		reveal,
		next,
		previous,
		marked: marks ? matches : NO_MATCHES,
		data,
		highlightUnit,
		pageMatches,
		color,
	}
}
