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
 * of the shell must wait for a later signal, such as {@link STYLED}. A check
 * that needs the effects of the content also waits for
 * {@link CONTENT_HYDRATED}.
 */
export const HYDRATED = `Object.keys(document.querySelector('h1') ?? {}).some((key) => key.startsWith('__reactFiber'))`

/**
 * A browser expression that is `true` when the full stylesheet of the page
 * loaded. The app renders the link of the sheet after the hydration commits
 * (`docs/app/root.tsx`), so the effects of the shell have run. The head of a
 * prerendered page also links its critical stylesheet with a precedence
 * (`writePageCss` in `docs/plugin/styles.ts`). That link loads before the
 * first paint, so the expression skips it. A Suspense
 * boundary in the content can hydrate later ({@link CONTENT_HYDRATED}).
 * {@link HYDRATED} is `true` earlier: on a loaded machine, the content stayed
 * as the prerendered markup for seconds after it, and a tab panel still had
 * the `tabindex` of the server.
 *
 * On a page that the docs server rendered with picks, the server writes the
 * link when the picks bring a new class (`scripts/docs/picks.ts`). There, the
 * expression tells nothing of the hydration, so a check waits for a result of
 * the hydrated page, such as a field that opens.
 */
export const STYLED = `document.querySelector('link[rel="stylesheet"][data-precedence]:not([href*="/assets/critical-"])')?.sheet != null`

/**
 * A browser expression that is `true` when each Suspense boundary and each
 * Activity boundary of the main region has hydrated. React can commit the
 * hydration of the shell, and so make {@link STYLED} `true`, while a boundary
 * in the content still holds the prerendered markup. React hydrates such a
 * boundary later, in a task of its own. Hydration moves no box, so a wait for
 * a still layout does not see it.
 *
 * The server writes a comment at the start of each boundary (`$` or `&`) and
 * at its end (`/$` or `/&`). The comments stay after hydration. A boundary has
 * hydrated when each element at its top level has a React fiber. React gives
 * an element its fiber when it renders the element, before the commit. So a
 * check of the first element only gives `true` when the hydration renders that
 * element and then stops at a later part, such as a lazy part whose chunk did
 * not load. Only the top level counts, because an element that the code of a
 * part adds, such as a map canvas, gets no fiber. A page with no main region
 * gives `true`. The check reads only the main region, because the shell holds
 * the boundary of the scripts of the router, whose elements get no fiber.
 */
export const CONTENT_HYDRATED = `(() => {
	const main = document.querySelector('main')

	if (!main) return true

	const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT)

	// The parent of each open boundary, which holds its top level.
	const open = []

	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (node.nodeType === Node.COMMENT_NODE) {
			if (node.data.startsWith('$') || node.data.startsWith('&')) open.push(node.parentNode)
			else if (node.data === '/$' || node.data === '/&') open.pop()

			continue
		}

		if (node.parentNode !== open.at(-1)) continue

		if (!Object.keys(node).some((key) => key.startsWith('__reactFiber'))) return false
	}

	return true
})()`

/** A browser expression that is `true` when no CSS transition runs. */
export const STILL = `document.getAnimations().every((animation) => !(animation instanceof CSSTransition))`
