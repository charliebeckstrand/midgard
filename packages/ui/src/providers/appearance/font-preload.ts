import { preload } from 'react-dom'

// The bundler of the app resolves the URL. It copies the font file to a file
// with a hash in its name, as it does for the `url()` of the same file in
// `fonts.css`, so the preload and the face request the same file. The link
// takes the path of the URL and not the full URL. The server render does not
// know the origin of the page, so only the path is the same in the server
// render and in the browser.
const FONT_PATH = new URL('../../fonts/google-sans-flex-latin.woff2', import.meta.url).pathname

/**
 * Preloads the file of the latin face of the ui font at a high priority.
 * {@link AppearanceProvider} calls it in its render, so an app does not.
 *
 * @remarks
 * `fonts.css` gives the face, with `font-display: block`. Text does not paint
 * until its face loads, but the layout of the page paints before it. The
 * browser finds the face only when a stylesheet and the text of the page are
 * ready, so without the preload, latin text waits for that late request. React
 * puts the link at the start of the head, before the module links, so the
 * browser requests the font first. The link has `crossorigin`, as each font
 * request has, so the face uses the file of the preload.
 *
 * No script loads the face, so the parse of the page and its first paint do
 * not wait for the font file.
 */
export function preloadFont(): void {
	preload(FONT_PATH, { as: 'font', type: 'font/woff2', crossOrigin: '', fetchPriority: 'high' })
}
