'use client'

import type { ReactNode, RefObject } from 'react'
import { createContext, use, useEffect } from 'react'
import { writeCookie } from 'ui/core'
import { COVERS_COOKIE } from '../utilities/covers-cookie'

/**
 * The life of the cookie: one day, in seconds. A reload is soon after a scroll, and a later
 * visit can open at the top.
 */
const MAX_AGE = 86_400

/**
 * The covers that load before the others when the request has no cookie. A phone shows them
 * first, and they are the first row of most wide screens. More would hold back the code of
 * the page.
 */
const FIRST_COVERS = '0-5'

const CoversInViewContext = createContext<string | undefined>(undefined)

/** Props for {@link CoversInViewProvider}. */
export type CoversInViewProviderProps = {
	/** The value of the cookie in the request, or `undefined` for none. */
	cookie: string | undefined
	children: ReactNode
}

/** Gives the covers that the reader last had in view to the collection for the server render. */
export function CoversInViewProvider({ cookie, children }: CoversInViewProviderProps) {
	return <CoversInViewContext value={cookie}>{children}</CoversInViewContext>
}

/** The first and the last index of the cards that the screen shows, or `undefined` for none. */
export function findInView(items: HTMLCollection | NodeListOf<Element>): string | undefined {
	// The cards and subtitles are in row order. Find the first item below the screen.
	let low = 0
	let high = items.length

	while (low < high) {
		const middle = Math.floor((low + high) / 2)

		const item = items.item(middle)

		if (item && item.getBoundingClientRect().top < window.innerHeight) low = middle + 1
		else high = middle
	}

	let first: string | undefined
	let last: string | undefined
	let rowAbove: number | undefined

	// Walk back through the visible rows. When a row starts above the screen,
	// check each card in it, because one can be taller than the next.
	for (let item = items.item(--low); item; item = items.item(--low)) {
		const { top, bottom } = item.getBoundingClientRect()

		if (rowAbove !== undefined && top < rowAbove) break

		if (top < 0) rowAbove = top

		const index = item.getAttribute('data-row-index')

		if (index === null || bottom <= 0) continue

		last ??= index
		first = index
	}

	return first && `${first}-${last}`
}

/**
 * Tells which covers load before the others: those that the reader last had in
 * view, or the first ones. A page that loads again opens at the same scroll
 * (`ScrollRestoration`). A lazy image starts to load only after the first paint, so there it
 * would show an empty sleeve for a moment. No other cover loads early, because it would delay
 * those in view.
 *
 * The browser sends the request of a reload before `pagehide`. Thus the hook writes the cookie
 * when the page opens and at the end of each scroll.
 *
 * @param container - The box that holds the records.
 * @param view - The phone list groups its rows and fits more covers on the first screen.
 * @returns Whether a cover or a group of covers overlaps the saved range.
 */
export function useCoversInView(
	container: RefObject<HTMLElement | null>,
	view: 'wall' | 'list' = 'wall',
): (start: number, end?: number) => boolean {
	const list = view === 'list'
	const fallback = list ? '0-15' : FIRST_COVERS
	const [first = 0, last = 0] = (use(CoversInViewContext) ?? fallback).split('-').map(Number)

	useEffect(() => {
		// With no `scrollend`, the cookie would name covers that the reader left long ago.
		// @fallback scrollend until floor
		if (!('onscrollend' in document)) return

		const save = () => {
			const box = container.current

			// The server also renders the phone list on wide screens, where CSS hides it.
			if (!box || (list && !box.getBoundingClientRect().height)) return

			const inView = findInView(list ? box.querySelectorAll('[data-row-index]') : box.children)

			if (inView) writeCookie(COVERS_COOKIE, inView, MAX_AGE)
		}

		save()

		document.addEventListener('scrollend', save)

		return () => document.removeEventListener('scrollend', save)
	}, [container, list])

	// A malformed cookie must not draw the entire list.
	const limit = list ? Math.min(last, first + 31) : last

	return (start, end = start) => end >= first && start <= limit
}
