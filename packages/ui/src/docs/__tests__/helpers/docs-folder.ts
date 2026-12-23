import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { onTestFinished } from 'vitest'
import type { PageSource } from '../../plugin/page-source.ts'

/** The code of a `page.ts` with `source`. */
export function formatPage(source: PageSource): string {
	return `export default ${JSON.stringify(source)}\n`
}

/**
 * Writes `files`, by path, to a folder of its own for the case, and gives the
 * folder. A test of the docs plugin reads its pages from it.
 */
export async function writeDocs(files: { readonly [file: string]: string }): Promise<string> {
	const root = await mkdtemp(path.join(tmpdir(), 'docs-pages-'))

	onTestFinished(() => rm(root, { recursive: true }))

	await Promise.all(
		Object.entries(files).map(async ([name, code]) => {
			const file = path.join(root, name)

			await mkdir(path.dirname(file), { recursive: true })

			await writeFile(file, code)
		}),
	)

	return root
}
