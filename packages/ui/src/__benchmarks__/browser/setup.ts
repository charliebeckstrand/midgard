/**
 * Browser bench setup: the production utility CSS, shared with the browser
 * test suite. The chart frame settles its measure → reflow → re-measure
 * chain against real computed style, without the stylesheet the figure's
 * `aspect-ratio` never applies and the chain has no fixed point to land on.
 * The stylesheet also gives the fonts of ui (`src/fonts/fonts.css`).
 *
 * An editable grid renders from a chunk of its own. Until the chunk is loaded,
 * the grid shows the read-only grid, and then it mounts again as an editable
 * grid. A QueryBuilder that reorders also mounts again in the board of its
 * pointer drag when that chunk arrives. The setup loads both chunks before each
 * file, so a bench measures the component of a page that already loaded them,
 * as the test setup does.
 *
 * Each file runs in a new tester frame, and each frame after the first loads
 * the module graph again. For each module of such a load, the renderer keeps
 * a shared memory descriptor of 2 MiB until the next garbage collection.
 * Without a collection, the renderer held more than 16,000 of these
 * descriptors partway through the suite. At that count, Chromium on the GitHub
 * runner failed all WebSockets of the page at the same time, and Vitest lost
 * its connection to the page. Thus the setup runs a full collection after each
 * file, and the renderer then holds fewer than 150 descriptors. The collection
 * runs after the last bench of the file, so no sample includes it.
 */
import '../../__tests__/browser/setup/tailwind.css'
import { afterAll } from 'vitest'
import { loadGridEditing } from '../../modules/grid/grid-data'
import { loadQueryBuilderDnd } from '../../modules/query/query-builder/use-query-builder-dnd'

await Promise.all([loadGridEditing(), loadQueryBuilderDnd()])

// The browser loads a font face only when text first needs it, and then it
// swaps the font in. A bench that sizes columns from their text would then
// measure the fallback face in one run and the font in the next. Each file
// thus loads the sans font before its first bench, so each run measures the
// same face.
await document.fonts.load('1em "Google Sans Flex"')

afterAll(() => {
	// `--js-flags=--expose-gc` in `vitest.bench.browser.config.ts` gives `gc`.
	if (typeof gc !== 'function') throw new Error('The bench browser has no `gc`.')

	gc()
})
