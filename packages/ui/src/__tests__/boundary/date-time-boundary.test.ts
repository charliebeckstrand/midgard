import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runtimeFiles } from '../helpers/import-graph'
import { parseImports } from '../helpers/source-imports'
import { srcDir, srcRelative } from '../helpers/walk-source'

// A `DateTime` formats its value with `Intl` and sizes its skeleton with the
// native `Date` (`date-time-stand.ts`), so it does not need
// `@internationalized/date`. A bundler keeps each static import, so one runtime
// import of the date library in the module graph of `DateTime` loads it on each
// page that shows a timestamp. This test walks that graph.

const dateTimeEntry = join(srcDir, 'components', 'date-time', 'index.ts')

/** Each runtime import of `@internationalized/date` in the files that `entry` reaches. */
function dateLibraryImports(entry: string): string[] {
	return [...runtimeFiles([entry])].flatMap((file) =>
		parseImports(readFileSync(file, 'utf8'))
			.filter(({ specifier, runtime }) => runtime && specifier === '@internationalized/date')
			.map(({ specifier }) => `${srcRelative(file)} → '${specifier}'`),
	)
}

describe('date-time boundary', () => {
	it('DateTime loads no @internationalized/date', () => {
		const imports = dateLibraryImports(dateTimeEntry)

		expect(
			imports,
			`\`DateTime\` must not load \`@internationalized/date\`. Read a wall-clock date through \`utilities/wall-date.ts\`, which uses only the native \`Date\`:\n  ${imports.join('\n  ')}`,
		).toEqual([])
	})

	it('detects the import of the date library in the ISO day helpers', () => {
		expect(dateLibraryImports(join(srcDir, 'core', 'iso-day.ts'))).not.toEqual([])
	})
})
