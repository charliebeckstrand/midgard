import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// `biome ci` and `biome check` exit 0 when they find only warnings. A rule at
// its default severity can thus give a warning, such as an unused import, that
// merges with no failure. Each Biome run of the gate gives
// `--error-on-warnings`, so a warning fails it as an error does. The gate is
// the `gate` job of CI, the root `lint` script that `pnpm check` runs, and the
// pre-commit hook. A script of `package.json` with `--write`, such as
// `lint:fix`, fixes files and is not a gate. The pre-commit hook also gives
// `--write`, but it is a gate, because it stops the commit.

/** The files that start a Biome run of the gate. Paths are relative to {@link workspaceRoot}. */
const GATE_FILES: readonly string[] = ['.github/workflows/ci.yml', 'package.json', 'lefthook.yml']

/**
 * The command lines of `file`: each script of a `package.json`, and each line
 * of a YAML file that is not a comment or a `name`. A line in the block of a
 * `run: |` step is a command line too.
 */
function commandLines(file: string): string[] {
	const text = readFileSync(join(workspaceRoot, file), 'utf8')

	if (file.endsWith('package.json')) {
		const scripts: Record<string, string> = JSON.parse(text).scripts ?? {}

		return Object.values(scripts)
	}

	return text.split('\n').filter((line) => !/^\s*(?:#|(?:-\s+)?name:)/.test(line))
}

/** A `biome ci` or `biome check` call, with or without flags before the command. */
const BIOME_RUN = /\bbiome(?:\s+-\S*)*\s+(?:ci|check)\b/

/** The command lines of `file` that run `biome ci` or `biome check`. */
function biomeRuns(file: string): string[] {
	return commandLines(file).filter((line) => BIOME_RUN.test(line))
}

describe('the Biome runs of the gate', () => {
	it.each(GATE_FILES)('%s starts a Biome run', (file) => {
		expect(biomeRuns(file)).not.toEqual([])
	})

	it.each(GATE_FILES)('%s fails each Biome run on a warning', (file) => {
		const runs = biomeRuns(file).filter(
			(run) => !(file === 'package.json' && /--write\b/.test(run)),
		)

		expect(runs.filter((run) => !/--error-on-warnings\b/.test(run))).toEqual([])
	})
})
