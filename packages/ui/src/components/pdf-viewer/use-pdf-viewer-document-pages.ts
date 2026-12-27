'use client'

import { useEffect, useMemo, useState } from 'react'
import { foldText } from '../../core/fold-text'
import { readPageText } from './pdf-viewer-document-cache'

/**
 * How many pages the search reads at a time.
 *
 * @remarks Each read of a group renders the search once. One page at a time would match the
 * whole text again for each page. The whole document at once would hold the first match until
 * the last page is read.
 */
const PAGES_PER_READ = 16

/** The texts of a document with no page read yet. One identity, so it starts no effect again. */
const UNREAD: ReadonlyMap<number, string> = new Map()

/**
 * Folds a text for the comparison: no diacritics, lower case, and one space for each run of
 * white space.
 *
 * @remarks The fold applies to each run of the data, to the text of the document, and to the
 * query, in the same way. A match is therefore an offset into folded text, and a fold that changes the length of a run
 * changes nothing that the search reads.
 * @internal
 */
export function fold(text: string) {
	return foldText(text).replace(/\s+/g, ' ').trim()
}

/**
 * A Chinese or Japanese character, or a mark that such text uses. The full-width forms are apart,
 * because they belong to no script.
 */
const UNSPACED = '[\\p{scx=Han}\\p{scx=Hiragana}\\p{scx=Katakana}\\uFF01-\\uFF60]'

/** The end of a text in Chinese or Japanese. An accent can be a mark of its own, before the fold. */
const UNSPACED_END = new RegExp(`${UNSPACED}\\p{M}*$`, 'u')

const UNSPACED_START = new RegExp(`^${UNSPACED}`, 'u')

/**
 * What a line end puts between the text before it and the text after it: a space, or nothing
 * between two Chinese or Japanese characters.
 *
 * @remarks Chinese and Japanese put no space between words, so a line can end inside a word. The
 * text of the page and the walk that places a match in the drawn runs both use this rule. With two
 * rules, a mark would move off its ink.
 * @internal
 */
export function lineGap(before: string, after: string) {
	return UNSPACED_START.test(after) && UNSPACED_END.test(before) ? '' : ' '
}

/** Inputs to {@link usePdfViewerDocumentPages}. @internal */
type PdfViewerDocumentPagesOptions = {
	/** The `src` that the viewer loads, or `undefined` when the consumer gives `pages`. */
	src: string | undefined
	/** The number of pages of the open document, or `0` while it loads. */
	pageCount: number
	/** Whether a query is there. The hook reads no text without one. */
	searching: boolean
	/** The 1-based pages that have OCR text, which the hook does not read. */
	ocrPages: ReadonlySet<number>
}

/**
 * Reads the text of each page of a `src` document for the search, in page order.
 *
 * @returns `texts` and `unread`. `texts` has the folded text of each page read so far, by its
 * 1-based page. `unread` is the first page that is left to read, or `null` when none is left.
 * @remarks The read starts with the first query, and it stops while no query is there. The
 * pages arrive in order, so a match that the search found keeps its index when more pages
 * arrive. A page that the document cannot read has no text.
 * @internal
 */
export function usePdfViewerDocumentPages({
	src,
	pageCount,
	searching,
	ocrPages,
}: PdfViewerDocumentPagesOptions): { texts: ReadonlyMap<number, string>; unread: number | null } {
	const [held, setHeld] = useState<{ src: string; texts: ReadonlyMap<number, string> } | null>(null)

	// The texts of another document are stale until the first read of this one lands.
	const texts = src !== undefined && held?.src === src ? held.texts : UNREAD

	const group = useMemo(() => {
		const pages: number[] = []

		for (let page = 1; page <= pageCount && pages.length < PAGES_PER_READ; page++) {
			if (!texts.has(page) && !ocrPages.has(page)) pages.push(page)
		}

		return pages
	}, [texts, ocrPages, pageCount])

	useEffect(() => {
		if (!searching || src === undefined || group.length === 0) return

		let current = true

		Promise.all(group.map((page) => readPageText(src, page - 1))).then((read) => {
			if (!current) return

			const next = new Map(texts)

			group.forEach((page, index) => {
				next.set(page, fold(read[index]?.text ?? ''))
			})

			setHeld({ src, texts: next })
		})

		return () => {
			current = false
		}
	}, [searching, src, group, texts])

	if (src === undefined) return { texts, unread: null }

	// A document that loads has each page to read, and does not give their number yet.
	return { texts, unread: pageCount === 0 ? 1 : (group[0] ?? null) }
}
