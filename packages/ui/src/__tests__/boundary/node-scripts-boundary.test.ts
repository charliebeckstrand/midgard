// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runtimeFiles } from '../helpers/import-graph'
import { parseImports, resolveSource } from '../helpers/source-imports'
import { uiRoot } from '../helpers/walk-source'

// Node runs the scripts of `package.json` with its own type stripping, not with
// a bundler. Node does not add an extension to a specifier, and it does not
// load the index of a folder. Thus each relative import that a script reaches
// at runtime must name its `.ts` file in full. Node also does not strip a `.tsx`
// file. A break shows only when someone runs the script, so this gate walks the
// runtime imports from each entry and reads each specifier. The walk reaches
// files in `src`, such as `server/root-marks.ts`, so those files answer to the
// same rule. A type-only import is erased, so it needs no extension.
//
// Tailwind also loads each `@plugin` of `ui/tailwind.css` with the `import()` of
// Node. When that import fails, Tailwind loads Babel to compile the plugin. The
// CSS stays correct, but each build and each dev server starts later. So the
// walk starts from each plugin too.

/** The entry of each script that Node runs, such as `scripts/docs/server.ts`. */
function nodeEntries(): string[] {
	const { scripts } = JSON.parse(readFileSync(join(uiRoot, 'package.json'), 'utf8')) as {
		scripts: Record<string, string>
	}

	const entries = Object.values(scripts).flatMap((command) =>
		[...command.matchAll(/\bnode\s+(scripts\/\S+\.ts)\b/g)].map((match) => match[1] as string),
	)

	return [...new Set(entries)].sort().map((entry) => join(uiRoot, entry))
}

/** The file of each Tailwind plugin that `ui/tailwind.css` loads, such as `src/core/touch/gap.ts`. */
function pluginEntries(): string[] {
	const folder = join(uiRoot, 'styles')

	const stylesheet = readFileSync(join(folder, 'tailwind.css'), 'utf8')

	return [...stylesheet.matchAll(/^@plugin\s+'([^']+)'/gm)].map((match) =>
		join(folder, match[1] as string),
	)
}

/** One reason for each way that a file that Node loads breaks the rule. */
function nodeBreaches(file: string): string[] {
	const reasons: string[] = []

	if (file.endsWith('.tsx')) reasons.push('is a .tsx file')

	for (const { specifier, runtime } of parseImports(readFileSync(file, 'utf8'))) {
		if (!runtime || !specifier.startsWith('.')) continue

		if (!/\.tsx?$/.test(specifier) && resolveSource(file, specifier) !== undefined) {
			reasons.push(`imports '${specifier}' with no file extension`)
		}
	}

	return reasons
}

describe('node scripts boundary', () => {
	const scripts = nodeEntries()

	const plugins = pluginEntries()

	const graph = [...runtimeFiles([...scripts, ...plugins])].sort()

	it('reads the entry of each script that Node runs, and each Tailwind plugin', () => {
		expect(scripts.length).toBeGreaterThan(0)

		expect(plugins.length).toBeGreaterThan(0)
	})

	it('reaches no .tsx file and no relative import without an extension', () => {
		const breaches = graph.flatMap((file) =>
			nodeBreaches(file).map((reason) => `${relative(uiRoot, file)} ${reason}`),
		)

		expect(breaches, 'name the .ts file of each relative import that Node loads').toEqual([])
	})
})
