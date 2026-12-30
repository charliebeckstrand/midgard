/** Keeps the scroll in the history entry when the reader leaves the page, and goes to it when the page loads. */
const SCRIPT = `addEventListener('pagehide',()=>history.replaceState({...history.state,scroll:scrollY},''));if(history.state?.scroll)scrollTo(0,history.state.scroll)`

/**
 * Restores the scroll of a page that loads again before the first paint, so
 * the page does not jump. WebKit does so only when the load is complete.
 * Render it after the content of the page.
 *
 * @remarks It is the one script that runs before the paint (CONVENTIONS
 * §3.13), because the server does not know the scroll. Firefox reads the
 * history entry of a reload before `pagehide`, so there the browser restores the
 * scroll by itself, and the top can show for one frame.
 */
export function ScrollRestoration() {
	return <script>{SCRIPT}</script>
}
