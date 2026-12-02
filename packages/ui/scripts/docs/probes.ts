/**
 * Browser expressions that tell when a page of the docs build is ready. A test
 * of `test:docs-build`, `docs:bench`, `docs:parity`, or `docs:shoot` waits for one in the
 * page, such as with `page.waitForFunction`.
 */

/**
 * A browser expression that is `true` when the hydration render gets to the
 * heading, for `test:docs-build` and `docs:bench`. Hydration gives the heading
 * a React fiber. A prerendered heading has none.
 *
 * The expression is `true` before the hydration commits. The client hydrates
 * in a transition, so React renders the page in slices, and the heading of
 * the shell gets its fiber before the content does. Effects run only after the
 * commit. On the bench page, the commit came well after the heading, and no
 * request or long task started between the two. A check that needs the effects
 * of the page must wait for a later signal, such as {@link STYLED}.
 */
export const HYDRATED = `Object.keys(document.querySelector('h1') ?? {}).some((key) => key.startsWith('__reactFiber'))`

/**
 * A browser expression that is `true` when the full stylesheet of the page
 * loaded. The app renders the link of the sheet after the hydration commits
 * (`docs/app/root.tsx`), so the effects of the shell have run. A Suspense
 * boundary in the content can hydrate later ({@link CONTENT_HYDRATED}).
 * {@link HYDRATED} is `true` earlier: on a loaded machine, the content stayed
 * as the prerendered markup for seconds after it, and a tab panel still had
 * the `tabindex` of the server.
 */
export const STYLED = `document.querySelector('link[rel="stylesheet"][data-precedence]')?.sheet != null`

/**
 * A browser expression that is `true` when each Suspense boundary of the main
 * region has hydrated. React can commit the hydration of the shell, and so
 * make {@link STYLED} `true`, while a boundary in the content still holds the
 * prerendered markup. React hydrates such a boundary later, in a task of its
 * own. Hydration moves no box, so a wait for a still layout does not see it.
 *
 * The server writes a comment that starts with `$` at the start of each
 * boundary, and the comments stay after hydration. A boundary has hydrated
 * when the first element in it has a React fiber. The check reads only the
 * main region, because the shell holds the boundary of the scripts of the
 * router, whose elements get no fiber.
 */
export const CONTENT_HYDRATED = `(() => {
	const walker = document.createTreeWalker(document.querySelector('main') ?? document.body, NodeFilter.SHOW_COMMENT)

	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (!node.data.startsWith('$')) continue

		let next = node.nextSibling

		while (next && next.nodeType !== Node.ELEMENT_NODE && !(next.nodeType === Node.COMMENT_NODE && next.data === '/$')) next = next.nextSibling

		if (next?.nodeType === Node.ELEMENT_NODE && !Object.keys(next).some((key) => key.startsWith('__reactFiber'))) return false
	}

	return true
})()`

/** A browser expression that is `true` when no CSS transition runs. */
export const STILL = `document.getAnimations().every((animation) => !(animation instanceof CSSTransition))`
