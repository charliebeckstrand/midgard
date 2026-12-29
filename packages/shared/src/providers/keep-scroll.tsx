/** The `sessionStorage` key of the path and the scroll, in px, of the last page that the tab left. */
const KEY = 'shared:scroll'

// Each load takes the value out of the storage, and a reload uses it only for
// the same path, because a reload can come before the page has its listener.
// The value has no query, because a query can hold a secret. Thus an early reload
// can use the scroll of the same path with another query. The browser then
// restores the true scroll after the load.
//
// With no value, and when the browser blocks the storage, the script does not
// scroll. The page then loads as it does with no script.
const SCRIPT = `{const [path,top]=JSON.parse(sessionStorage.getItem('${KEY}')??'[]');sessionStorage.removeItem('${KEY}');addEventListener('pagehide',()=>{sessionStorage.setItem('${KEY}',JSON.stringify([location.pathname,scrollY]))});if(path===location.pathname&&performance.getEntriesByType('navigation')[0]?.type==='reload')scrollTo({top,behavior:'instant'})}`

/**
 * An inline script that keeps the scroll of the page through a reload. Render
 * it after the content of the page, and before the mark that ends the shell.
 *
 * On a reload, WebKit restores the scroll only after the `load` event
 * (`FrameLoader::checkLoadCompleteForThisFrame`). Firefox can also paint before
 * it restores the scroll. Thus the reader sees the top of the page first, and
 * then a jump. The script scrolls while the first paint waits for the mark. The
 * browser then restores the same scroll, and nothing moves.
 *
 * @remarks It is the one script that runs before the paint (CONVENTIONS
 * §3.13). The server does not know the scroll, and no CSS of WebKit sets it.
 * Content that streams after the shell is not there yet, so a page that is
 * too short without it still moves when the browser restores the scroll.
 * Hydration does not run the script again.
 */
export function KeepScroll() {
	return <script>{SCRIPT}</script>
}
