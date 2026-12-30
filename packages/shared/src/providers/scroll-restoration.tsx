// The history entry has the scroll only while the reader is away from the page.
// Else a page that ends with no `pagehide`, such as a tab that iOS discards,
// loads again at an older scroll.
const SCRIPT = `{
const keep = (scroll) => history.replaceState({ ...history.state, scroll }, '')
addEventListener('pagehide', () => keep(scrollY))
addEventListener('pageshow', () => keep(0))
if (history.state?.scroll) scrollTo(0, history.state.scroll)
}`

/**
 * Restores the scroll of a page that loads again before the first paint, so
 * the page does not jump. WebKit does so only when the load is complete.
 * Render it after the content of the page. Content that streams after the
 * script is not there yet, so a page that is too short without it can still
 * move.
 *
 * @remarks It is the one script that runs before the paint (CONVENTIONS
 * §3.13), because the server does not know the scroll. Firefox reads the
 * history entry of a reload before `pagehide`, so there the browser restores the
 * scroll by itself, and the top can show for one frame.
 */
export function ScrollRestoration() {
	return <script>{SCRIPT}</script>
}
