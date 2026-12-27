/**
 * Removes the hash from the URL of the page. A click on a link to `#id` puts the
 * hash there, and the page keeps it for each later case and file that it serves.
 * The two setups call it, so each case starts with no hash.
 */
export function clearHash(): void {
	if (location.hash) history.replaceState(history.state, '', location.pathname + location.search)
}
