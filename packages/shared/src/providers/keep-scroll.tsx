/** The `sessionStorage` key of the scroll of the last page that the tab left, in px. */
const KEY = 'shared:scroll'

// A reload always follows the `pagehide` of the same page in the same tab, so
// the value needs no address.
//
// When the browser blocks the storage, the script throws. The page then loads
// as it does with no script.
const SCRIPT = `addEventListener('pagehide',()=>{sessionStorage.setItem('${KEY}',scrollY)});if(performance.getEntriesByType('navigation')[0]?.type==='reload')scrollTo({top:Number(sessionStorage.getItem('${KEY}')),behavior:'instant'})`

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
