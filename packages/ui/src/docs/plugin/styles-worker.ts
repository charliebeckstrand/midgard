import { workerData } from 'piscina'
import type { CriticalCssData } from './styles.ts'
import { writePageCss } from './styles.ts'

// A thread of the pool of `writeCriticalCss` (`styles.ts`). Node runs this
// file with the types removed, so the file and each file that it imports
// must use only the TypeScript syntax that Node can remove.

/** Writes the critical CSS of `page`. */
export function run(page: string): Promise<void> {
	return writePageCss(workerData as CriticalCssData, page)
}
