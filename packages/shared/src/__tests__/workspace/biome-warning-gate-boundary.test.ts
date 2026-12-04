import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// `biome ci` and `biome check` exit 0 when they find only warnings. A rule at
// its default severity can thus give a warning, such as an unused import, that
// merges with no failure. Each Biome run of the gate gives
// `--error-on-warnings`, so a warning fails it as an error does. The gate is
// the `gate` job of CI, the root `lint` script that `pnpm check` runs, and the
// pre-commit hook. A run with `--write` fixes files and is not a gate.

/** The files that start a Biome run of the gate. Paths are relative to {@link workspaceRoot}. */
const GATE_FILES: readonly string[] = ['.github/workflows/ci.yml', 'package.json', 'lefthook.yml']

/**
 * The commands of `file`: each `run` of a YAML file, and each script of a
 * `package.json`. A comment or a job name that names Biome is not a command.
 */
function commands(file: string): string[] {
	const text = readFileSync(join(workspaceRoot, file), 'utf8')

	if (file.endsWith('package.json')) {
		const scripts: Record<string, string> = JSON.parse(text).scripts ?? {}

		return Object.values(scripts)
	}

	return [...text.matchAll(/^\s*(?:-\s+)?run:\s*(.+)$/gm)].map((match) => match[1] ?? '')
}

/** The commands of `file` that run `biome ci` or `biome check`. */
function biomeRuns(file: string): string[] {
	return commands(file).filter((command) => /\bbiome (?:ci|check)\b/.test(command))
}

describe('the Biome runs of the gate', () => {
	it.each(GATE_FILES)('%s starts a Biome run', (file) => {
		expect(biomeRuns(file)).not.toEqual([])
	})

	it.each(GATE_FILES)('%s fails each Biome run on a warning', (file) => {
		const runs = biomeRuns(file).filter((run) => !/--write\b/.test(run))

		expect(runs.filter((run) => !/--error-on-warnings\b/.test(run))).toEqual([])
	})
})
