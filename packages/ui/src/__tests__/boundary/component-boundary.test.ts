import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSourceFile, stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// A component composes through the public surface of each other unit, and not
// through its files. So a component's index.ts re-exports only from within its
// own folder, or from its owning kata: `recipes/kata/<same-name>` and any
// sub-kata `recipes/kata/<same-name>-<anything>`. Kata variants are part of the
// component's public API; re-exporting from a sibling component's internals is
// not. A module barrel can also re-export from the internal primitive of its
// own name (`primitives/<same-name>/<file>`). That primitive holds the contract
// that the components read below the module, and the module is its public
// surface. A module barrel can also re-export from `plot`, the layer that the
// chart and the map share (REFERENCE.md §1). A public type of the chart that
// the map also reads, such as `ChartPress`, lives there.
//
// The `no-deep-main-file-import` Biome plugin holds the other half: no file
// imports the main file of a sibling unit (`'../<other>/<other>'`).

const componentsDir = join(srcDir, 'components')

const modulesDir = join(srcDir, 'modules')

const plotDir = join(srcDir, 'plot')

const providersDir = join(srcDir, 'providers')

const structureDir = join(srcDir, 'structure')

const primitivesDir = join(srcDir, 'primitives')

const layoutsDir = join(srcDir, 'layouts')

const REEXPORT_FROM = /export\s+(?:\*|\{[^}]*\}|type\s+\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/g

describe('component internals boundary', () => {
	it("a component's index.ts re-exports only from within its own folder", () => {
		const violations: string[] = []

		for (const dir of [componentsDir, modulesDir, structureDir]) {
			const label = srcRelative(dir)

			for (const entry of readdirSync(dir, { withFileTypes: true })) {
				if (!entry.isDirectory()) continue

				const indexPath = join(dir, entry.name, 'index.ts')

				try {
					statSync(indexPath)
				} catch {
					continue
				}

				const source = readFileSync(indexPath, 'utf8')

				for (const match of source.matchAll(REEXPORT_FROM)) {
					const target = match[1]

					if (!target || target.startsWith('./')) continue

					if (isOwnKataReexport(target, entry.name)) continue

					if (dir === modulesDir && isOwnPrimitiveReexport(target, entry.name)) continue

					if (dir === modulesDir && target.startsWith('../../plot/')) continue

					violations.push(`${label}/${entry.name}/index.ts → ${target}`)
				}
			}
		}

		expect(
			violations,
			`component barrel re-exports a sibling's files. Re-export from the folder of the component or its own kata, and let a consumer import the sibling through its barrel:\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	// Rendering `<XxxContext value={…}>` makes the module a client module: the
	// package's subpath exports resolve to raw source, so a missing directive
	// surfaces as an RSC crash only at runtime in a consuming Next app. A
	// provider without a directive renders a small client leaf that writes the
	// context, as `DensityProvider` renders the `Density` primitive.
	it("a module that renders a Context provider carries 'use client'", () => {
		const violations: string[] = []

		const PROVIDER_JSX = /<[A-Z][A-Za-z]*Context[\s>]/

		for (const dir of [componentsDir, modulesDir, plotDir, providersDir, structureDir])
			walkSource(dir, (file, content) => {
				if (!file.endsWith('.tsx')) return

				if (!PROVIDER_JSX.test(content)) return

				if (content.startsWith("'use client'")) return

				violations.push(srcRelative(file))
			})

		expect(
			violations,
			`Context provider rendered without 'use client' (crashes in RSC). Open the file with 'use client', or render a small client leaf that writes the context:\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	// A module with no directive is a server module when an RSC tree imports it
	// first. A component in that module that calls a hook then crashes in RSC,
	// and it works in the client only while a client file imports it. So each
	// `.tsx` file that calls a hook carries 'use client'. A `.ts` hook file needs
	// no directive, because only a client component can call its hook.
	it("a component file that calls a hook carries 'use client'", () => {
		const violations: string[] = []

		const HOOK_CALL = /\buse[A-Z]\w*\(/

		for (const dir of [componentsDir, modulesDir, plotDir, primitivesDir, layoutsDir, structureDir])
			walkSource(dir, (file, content) => {
				if (!file.endsWith('.tsx') || file.endsWith('.test.tsx')) return

				if (content.startsWith("'use client'")) return

				if (HOOK_CALL.test(stripSourceComments(content))) violations.push(srcRelative(file))
			})

		expect(
			violations,
			`hook call in a .tsx file without 'use client' (open the file with 'use client'):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	// A provider file with no directive stays server-renderable, so an RSC tree
	// can host its provider (REFERENCE.md §2). A hook in that file is a client
	// read that the server graph can import with no signal. Put the hook in its
	// own 'use client' file, as `glass/context.ts` and `locale/use-format.ts` do.
	it("a provider file without 'use client' holds no hook", () => {
		const violations: string[] = []

		const HOOK = /\buse(?:[A-Z]\w*)?\(/

		walkSource(providersDir, (file, content) => {
			if (!isSourceFile(file)) return

			if (content.startsWith("'use client'")) return

			if (HOOK.test(stripSourceComments(content))) violations.push(srcRelative(file))
		})

		expect(
			violations,
			`hook in a provider file without 'use client' (move it to a client file):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})

function isOwnKataReexport(target: string, component: string): boolean {
	const kataName = target.match(/recipes\/kata\/([a-z][a-z0-9-]*)$/)?.[1]

	if (!kataName) return false

	return kataName === component || kataName.startsWith(`${component}-`)
}

function isOwnPrimitiveReexport(target: string, unit: string): boolean {
	return target.match(/^\.\.\/\.\.\/primitives\/([a-z][a-z0-9-]*)\/[a-z][a-z0-9-]*$/)?.[1] === unit
}
