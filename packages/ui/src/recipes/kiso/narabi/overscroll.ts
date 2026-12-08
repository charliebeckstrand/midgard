/**
 * Narabi overscroll: the scroll chain of a scroller on the block axis. A
 * scroller of an overlay or of chrome contains its overscroll, so a scroll at
 * its end does not move on to the page. Thus, on iOS, it does not start
 * pull-to-refresh, which closes the overlay. An in-flow scroller keeps the
 * default, so a wheel that it cannot use scrolls the page (CONVENTIONS §5.17).
 * `overscroll-boundary.test.ts` keeps each class or style that stops the chain
 * in this file.
 *
 * Layer: kiso · Concern: scroll chain
 */

export const overscroll = {
	/** The scroller of an overlay or of chrome. An in-flow scroller does not take it. */
	contain: 'overscroll-contain',
} as const
