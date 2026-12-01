import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { units } from '../helpers/public-barrels'
import { uiRoot } from '../helpers/walk-source'

// Each module and each structure unit has one import path, the nested one:
// `ui/modules/<name>` or `ui/structure/<name>`. The `./*` key gives the
// components. Next.js resolves only the first target of an `exports` fallback
// array, so `./*` has one target, and a fallback array cannot add a bare path
// for a unit.

type Target = { types: string; default: string }

const pkg = JSON.parse(readFileSync(join(uiRoot, 'package.json'), 'utf8')) as {
	exports: Record<string, Target | Target[] | string>
}

describe('package exports', () => {
	it('gives the ./* fallback one target, because Next.js resolves only the first', () => {
		expect(
			Array.isArray(pkg.exports['./*']),
			'give the ./* key of package.json exports one target, because Next.js resolves only the first',
		).toBe(false)
	})

	it.each(['modules', 'structure'])('gives no %s unit a bare key', (layer) => {
		const bare = units(layer).filter((name) => `./${name}` in pkg.exports)

		expect(
			bare,
			'remove the bare key from package.json exports: a module or a structure unit has only its nested path',
		).toEqual([])
	})
})
