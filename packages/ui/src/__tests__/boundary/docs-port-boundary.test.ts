// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { uiRoot } from '../helpers/walk-source'

// The dev server and `docs:preview` serve the docs app at one port, and the
// `inspect` skill gives that port. `docs:shoot` uses the same port by default,
// so a screenshot of the running docs app needs no `--origin`. Each file holds
// the port as a literal, so this gate holds the three literals equal.

/** The first match of `pattern` in the file at `path`, relative to `ui`. */
function read(path: string, pattern: RegExp): string | undefined {
	return readFileSync(join(uiRoot, path), 'utf8').match(pattern)?.[1]
}

describe('docs port', () => {
	it('is the same in the dev server, in docs:preview, and in docs:shoot', () => {
		const dev = read('src/docs/vite.config.ts', /server:\s*\{\s*port:\s*(\d+)/)

		const preview = read('scripts/docs/server.ts', /process\.env\.PORT \?\? (\d+)/)

		const shoot = read(
			'scripts/docs/shoot.ts',
			/origin: \{ type: 'string', default: 'http:\/\/localhost:(\d+)' \}/,
		)

		expect(dev).toBeDefined()

		expect(preview).toBe(dev)

		expect(shoot).toBe(dev)
	})
})
