// @vitest-environment node

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import browserslist from 'browserslist'
import { describe, expect, it } from 'vitest'
import { features } from 'web-features'
import { stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative, uiRoot, workspaceRoot } from '../helpers/walk-source'

// The fallback ledger (CONVENTIONS §11.3).
//
// `.browserslistrc` gives two tiers. The floor is the top of the file, and the
// enhanced tier is its `[enhanced]` section. Each fallback carries a tag that
// names the feature that it stands in for, from the web-features data, and the
// tier that it waits for:
//
//   @fallback <feature id> until <tier>
//
// When each browser of the named tier supports the feature, the fallback has
// no reader for that feature, and this test fails with the files to change. A
// fallback that stands in for more than one feature carries a tag for each,
// and goes with its last tag. A fallback for a
// bug of an engine has no feature id, so it takes a note in place of the id:
//
//   @fallback bug <note> until <tier>
//
// The data cannot tell when an engine fixes a bug, so a bug tag fails on its
// form only. A raise of a tier reviews each bug tag of that tier.
//
// A file that has a known shape of a fallback, and no tag, also fails. The
// shapes are a reference to an API of the floor plugin
// (`no-api-above-browser-floor.grit`) in code or in prose, a feature query
// (`CSS.supports`, `@supports`, or the `supports-[…]` variant of Tailwind),
// and the legacy build of pdf.js. The plugin stops a direct call of each API,
// so each other reference is a guard, a stand-in, or the prose of one.

/** The tiers of `.browserslistrc`, by the name that a tag gives. */
const TIERS = ['floor', 'enhanced'] as const

type Tier = (typeof TIERS)[number]

/** The browsers of web-features. */
type Browser =
	| 'chrome'
	| 'chrome_android'
	| 'edge'
	| 'firefox'
	| 'firefox_android'
	| 'safari'
	| 'safari_ios'

/**
 * The browser of web-features for each browser of `.browserslistrc` that ships
 * its own engine version. A WebView on Android has the version of its
 * Chromium.
 */
const ENGINE: Record<string, Browser> = {
	chrome: 'chrome',
	edge: 'edge',
	firefox: 'firefox',
	safari: 'safari',
	ios_saf: 'safari_ios',
	and_chr: 'chrome_android',
	and_ff: 'firefox_android',
	android: 'chrome_android',
}

/**
 * The Chromium version of each Opera and Samsung Internet version that a tier
 * names. Their own versions do not follow Chromium, and web-features has no
 * data for them. The source is the `engine_version` of each release in MDN
 * browser-compat-data.
 */
const CHROMIUM: Record<string, { browser: Browser; versions: Record<string, string> }> = {
	opera: { browser: 'chrome', versions: { '111': '125', '120': '135' } },
	samsung: { browser: 'chrome_android', versions: { '27': '125', '29': '136' } },
}

/** One `browser >= version` line of a tier. */
type Line = { name: string; version: string }

/** Compares two dotted versions. */
function compare(a: string, b: string): number {
	const left = a.split('.').map(Number)
	const right = b.split('.').map(Number)

	for (let i = 0; i < Math.max(left.length, right.length); i++) {
		const step = (left[i] ?? 0) - (right[i] ?? 0)

		if (step !== 0) return step
	}

	return 0
}

const BROWSERSLISTRC = join(workspaceRoot, '.browserslistrc')

/** The lines of each tier. */
function readTiers(): Record<Tier, Line[]> {
	const config = browserslist.parseConfig(readFileSync(BROWSERSLISTRC, 'utf8'))

	const lines = (queries: string[] | undefined) =>
		(queries ?? []).map((query) => {
			const match = /^(\w+) >= ([\d.]+)$/.exec(query)

			if (!match)
				throw new Error(`write each line of .browserslistrc as "browser >= version": ${query}`)

			return { name: match[1] as string, version: match[2] as string }
		})

	return { floor: lines(config.defaults), enhanced: lines(config.enhanced) }
}

/** The browser of web-features and its version for `line`, or a reason that it has none. */
function resolveEngine(line: Line): { browser: Browser; version: string } | string {
	const own = ENGINE[line.name]

	if (own) return { browser: own, version: line.version }

	const derived = CHROMIUM[line.name]

	if (!derived) return `map ${line.name} to its engine in this test`

	const version = derived.versions[line.version]

	if (!version) {
		return `add the Chromium version of ${line.name} ${line.version} to CHROMIUM, from the engine_version of MDN browser-compat-data`
	}

	return { browser: derived.browser, version }
}

/** Whether each browser of `lines` supports `support`. */
function hasSupport(lines: Line[], support: Partial<Record<Browser, string>>): boolean {
	return lines.every((line) => {
		const engine = resolveEngine(line)

		if (typeof engine === 'string') return false

		const since = support[engine.browser]

		return since !== undefined && compare(engine.version, since.replace(/^≤/, '')) >= 0
	})
}

/** One tag of the ledger. */
type Tag = { file: string; feature: string | null; note: string | null; tier: string }

/** A `@fallback` tag: a feature id or a bug note, then the tier. */
const TAG = /@fallback\s+(?:bug\s+(.+?)|([a-z0-9-]+))\s+until\s+(\S+)\s*$/

/** Each line that opens a `@fallback` tag. */
const OPENER = /@fallback\b.*$/gm

/** The names of each API of the floor plugin, such as `URL.parse` and `CloseWatcher`. */
function readFloorApis(): string[] {
	const plugin = readFileSync(
		join(workspaceRoot, '.biome/plugins/no-api-above-browser-floor.grit'),
		'utf8',
	)

	return [...plugin.matchAll(/`(?:new )?(?:\$_\.)?([\w.]+)\(\$\.\.\.\)`/g)].map(
		([, name]) => name as string,
	)
}

/** The shapes of a fallback that need a tag. */
function buildShapes(): { label: string; regex: RegExp; prose: boolean }[] {
	const apis = readFloorApis().map((name) => name.replaceAll('.', '\\.'))

	return [
		{
			label: 'an API above the floor',
			regex: new RegExp(`\\b(?:${apis.join('|')})\\b`),
			prose: true,
		},
		{
			label: 'a feature query',
			regex: /CSS\.supports\b|@supports\b|\bsupports-\[|CSSStartingStyleRule/,
			prose: false,
		},
		{ label: 'the legacy build of pdf.js', regex: /pdfjs-dist\/legacy\//, prose: false },
	]
}

/**
 * The folders that run only on a server. No browser loads their code, so a
 * fallback there is not a fallback of a browser.
 */
const SERVER_ONLY: ReadonlySet<string> = new Set(['server'])

/** Each source file and stylesheet of `src` and `styles` that a browser loads, with its text. */
function readSources(): Map<string, string> {
	const files = new Map<string, string>()

	for (const root of [srcDir, join(uiRoot, 'styles')]) {
		walkSource(
			root,
			(file, content) => files.set(srcRelative(file), content),
			SERVER_ONLY,
			(file) => /\.(?:tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file),
		)
	}

	return files
}

const sources = readSources()

const tiers = readTiers()

const tags: Tag[] = []

const malformed: string[] = []

for (const [file, text] of sources) {
	for (const [line] of text.matchAll(OPENER)) {
		const match = TAG.exec(line)

		if (!match) {
			malformed.push(`${file}: ${line.trim()}`)

			continue
		}

		tags.push({ file, note: match[1] ?? null, feature: match[2] ?? null, tier: match[3] as string })
	}
}

describe('the fallback ledger', () => {
	it('reads each shape of a tag', () => {
		expect(TAG.exec(' * @fallback abortsignal-any until floor')?.slice(1)).toEqual([
			undefined,
			'abortsignal-any',
			'floor',
		])

		expect(TAG.exec('// @fallback bug a note until enhanced')?.slice(1)).toEqual([
			'a note',
			undefined,
			'enhanced',
		])

		expect(TAG.exec(' * @fallback abortsignal-any')).toBeNull()
	})

	it('finds the API names of the floor plugin', () => {
		expect(readFloorApis()).toContain('URL.parse')

		expect(readFloorApis()).toContain('CloseWatcher')

		expect(readFloorApis()).toContain('requestIdleCallback')
	})

	it('gives each tier a version of each browser, and no lower than the floor', () => {
		const names = (lines: Line[]) => lines.map((line) => line.name).sort()

		expect(
			names(tiers.enhanced),
			'give the [enhanced] section a line for each line of the floor',
		).toEqual(names(tiers.floor))

		const problems: string[] = []

		for (const tier of TIERS) {
			for (const line of tiers[tier]) {
				const engine = resolveEngine(line)

				if (typeof engine === 'string') problems.push(`${tier}: ${engine}`)

				const floor = tiers.floor.find((other) => other.name === line.name)

				if (floor && compare(line.version, floor.version) < 0) {
					problems.push(`${tier}: ${line.name} ${line.version} is below the floor ${floor.version}`)
				}

				// A version above the last release gives no browser, and browserslist does not throw.
				if (browserslist(`${line.name} >= ${line.version}`).length === 0) {
					problems.push(
						`${tier}: browserslist knows no ${line.name} release at ${line.version} or later`,
					)
				}
			}
		}

		expect(problems).toEqual([])
	})

	it('writes each tag in its form', () => {
		const problems = [
			...malformed.map(
				(line) =>
					`${line} (write "@fallback <feature id> until <tier>" or "@fallback bug <note> until <tier>")`,
			),
			...tags
				.filter((tag) => !(TIERS as readonly string[]).includes(tag.tier))
				.map((tag) => `${tag.file}: "${tag.tier}" is not a tier (${TIERS.join(', ')})`),
		]

		expect(problems).toEqual([])
	})

	it('names a feature of web-features in each tag', () => {
		const problems: string[] = []

		for (const tag of tags) {
			if (tag.feature === null) continue

			const entry = features[tag.feature]

			if (!entry) problems.push(`${tag.file}: web-features has no feature "${tag.feature}"`)
			else if (entry.kind !== 'feature') {
				const targets = entry.kind === 'moved' ? [entry.redirect_target] : entry.redirect_targets

				problems.push(
					`${tag.file}: web-features ${entry.kind} "${tag.feature}" to ${targets.join(', ')}`,
				)
			}
		}

		expect(problems).toEqual([])
	})

	it('keeps no fallback that its tier covers', () => {
		const covered: string[] = []

		for (const tag of tags) {
			if (tag.feature === null || !(TIERS as readonly string[]).includes(tag.tier)) continue

			const entry = features[tag.feature]

			if (entry?.kind !== 'feature' || !entry.status) continue

			if (hasSupport(tiers[tag.tier as Tier], entry.status.support)) {
				covered.push(`${tag.file}: ${tag.feature}`)
			}
		}

		expect(
			covered,
			'the tier of each tag below supports its feature: delete the tag, and delete the fallback with its last tag',
		).toEqual([])
	})

	it('tags each fallback', () => {
		const untagged: string[] = []

		for (const [file, text] of sources) {
			if (tags.some((tag) => tag.file === file)) continue

			const code = stripSourceComments(text)

			for (const { label, regex, prose } of buildShapes()) {
				if (regex.test(prose ? text : code)) untagged.push(`${file}: ${label}`)
			}
		}

		expect(
			untagged,
			'give each fallback below a tag: "@fallback <feature id> until <tier>" (CONVENTIONS §11.3)',
		).toEqual([])
	})
})
