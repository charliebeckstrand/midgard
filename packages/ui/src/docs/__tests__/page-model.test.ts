// @vitest-environment node
import { utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseAst } from 'vite'
import { describe, expect, it } from 'vitest'
import type { BarrelApi, PropApi } from '../plugin/api.ts'
import { buildPage, formatRoute } from '../plugin/page-model.ts'
import type { PageSource } from '../plugin/page-source.ts'
import { formatPage, writeDocs } from './helpers/docs-folder.ts'

// The model of a page joins its `page.ts`, the files of its folder, and the API
// data of its component. So a state needs no line in the page, and a page that
// leaves something out does not build.

const PAGE = 'components/thing'

/** The code of an example that takes `params`. */
const example = (params = '') => `export default function Example(${params}) {\n\treturn null\n}\n`

/** The code of a playground that returns `jsx`. */
const playground = (jsx = '<Thing />') =>
	`import { Part, Thing } from 'ui/thing'\n\nexport default function ThingPlayground() {\n\treturn ${jsx}\n}\n`

/** The API data of a barrel with the component `Thing`, which declares the props `names`. */
function createApi(names: readonly string[], elements?: string[]): BarrelApi {
	const props = names.map((name): PropApi => ({ name, type: 'unknown' }))

	return { Thing: { name: 'Thing', props, events: [], ...(elements && { elements }) } }
}

type Folder = { source?: PageSource; files?: { readonly [name: string]: string }; api?: BarrelApi }

/** Builds the model of a page with `source` and with the examples `files`. */
async function build({ source = {}, files = {}, api = {} }: Folder) {
	const pages = await writeDocs({
		[`${PAGE}/page.ts`]: formatPage({ api: PAGE, ...source }),
		...Object.fromEntries(
			Object.entries(files).map(([name, code]) => [`${PAGE}/${name}.tsx`, code]),
		),
	})

	return buildPage(PAGE, { pages, parse: parseAst, readApi: async () => api })
}

/** The id of each section of a page, in order. */
const ids = async (folder: Folder) => (await build(folder)).sections.map(({ id }) => id)

describe('the sections of a page', () => {
	it('are the playground, the listed examples, and then each state in the order of the docs', async () => {
		const { sections } = await build({
			source: { examples: ['with-icon', 'as-link'] },
			files: {
				'as-link': example(),
				controlled: example(),
				'disabled-part': example(),
				'in-a-form': example(),
				playground: playground(),
				validation: example(),
				'with-icon': example(),
				// A file with no default export is a part that examples share.
				parts: 'export function Part() {\n\treturn null\n}\n',
			},
			api: createApi(['disabled', 'readOnly']),
		})

		expect(sections.map(({ id, title }) => [id, title])).toEqual([
			['playground', 'Playground'],
			['with-icon', 'With icon'],
			['as-link', 'As link'],
			['controlled', 'Controlled'],
			['disabled', 'Disabled'],
			['disabled-part', 'Disabled part'],
			['read-only', 'Read only'],
			['validation', 'Validation'],
			['in-a-form', 'In a form'],
		])
	})

	it('put a state that the page lists for its options at its place too', async () => {
		const { sections } = await build({
			source: { examples: ['with-icon', { file: 'validation', remount: 'reset' }] },
			files: { playground: playground(), 'with-icon': example(), validation: example() },
			api: createApi(['disabled']),
		})

		expect(sections.map(({ id, remount }) => [id, remount])).toEqual([
			['playground', undefined],
			['with-icon', undefined],
			['disabled', undefined],
			['validation', 'reset'],
		])
	})

	it('keep a state that the page lists before a feature there', async () => {
		const folder = {
			source: { examples: ['disabled', 'with-icon'] },
			files: { playground: playground(), 'with-icon': example() },
			api: createApi(['disabled']),
		}

		expect(await ids(folder)).toEqual(['playground', 'disabled', 'with-icon'])
	})

	it('name the files whose calls their Actions show', async () => {
		const { sections } = await build({
			source: { examples: ['with-icon'] },
			files: {
				'with-icon': `import { Part } from './parts.tsx'\n\n${example()}`,
				parts: 'export function Part() {\n\treturn null\n}\n',
			},
		})

		expect(sections[0]?.files).toEqual([`${PAGE}/with-icon.tsx`, `${PAGE}/parts.tsx`])
	})
})

describe('a state that the playground shows', () => {
	it('sets the prop of the state on the component of the page, and logs no Actions', async () => {
		const { sections } = await build({
			files: { playground: playground() },
			api: createApi(['readOnly']),
		})

		expect(sections[1]).toEqual({
			id: 'read-only',
			title: 'Read only',
			file: 'playground',
			files: [],
			edits: { Thing: { readOnly: true } },
		})
	})

	it('sets the prop on the component that the page names', async () => {
		const { sections } = await build({
			source: { playground: { component: 'Part' } },
			files: { playground: playground('<Thing><Part /></Thing>') },
			api: {
				...createApi([]),
				Part: { name: 'Part', props: [{ name: 'disabled', type: 'boolean' }], events: [] },
			},
		})

		expect(sections[1]?.edits).toEqual({ Part: { disabled: true } })
	})

	it('gives way to a file of the state', async () => {
		const { sections } = await build({
			files: { playground: playground(), disabled: example() },
			api: createApi(['disabled']),
		})

		expect(sections[1]).toMatchObject({ id: 'disabled', file: 'disabled' })

		expect(sections).toHaveLength(2)
	})

	it('comes from an attribute of the elements of the component too', async () => {
		const files = { playground: playground(), controlled: example() }

		expect(await ids({ files, api: createApi([], ['div', 'textarea']) })).toEqual([
			'playground',
			'controlled',
			'disabled',
			'read-only',
		])
	})

	it('does not come from a deprecated prop', async () => {
		const props = [{ name: 'disabled', type: 'boolean', deprecated: 'Use `locked`.' }]

		const api = { Thing: { name: 'Thing', props, events: [] } }

		expect(await ids({ files: { playground: playground() }, api })).toEqual(['playground'])
	})

	// Not each page with an `animate` prop has an example of it, so the page lists the state.
	it('is Animated only when the page lists it, with a Replay', async () => {
		const folder = { files: { playground: playground() }, api: createApi(['animate']) }

		expect(await ids(folder)).toEqual(['playground'])

		const { sections } = await build({ ...folder, source: { examples: ['animated'] } })

		expect(sections[1]).toMatchObject({
			id: 'animated',
			remount: 'replay',
			edits: { Thing: { animate: true } },
		})
	})

	it('has the remount button that the page gives', async () => {
		const { sections } = await build({
			source: { examples: [{ file: 'animated', remount: 'reset' }] },
			files: { animated: example() },
		})

		expect(sections[0]?.remount).toBe('reset')
	})
})

describe('the options of a frame', () => {
	it('go from the page to each example, and an example overrides them', async () => {
		const { sections } = await build({
			source: {
				box: 'column',
				viewport: true,
				playground: { box: 'content' },
				examples: ['with-icon', { file: 'as-link', viewport: false, remount: 'reset' }],
			},
			files: { playground: playground(), 'with-icon': example(), 'as-link': example() },
			api: createApi(['disabled']),
		})

		const frames = sections.map(({ box, viewport, remount }) => ({ box, viewport, remount }))

		expect(frames).toEqual([
			{ box: 'content', viewport: true, remount: undefined },
			{ box: 'column', viewport: true, remount: undefined },
			{ box: 'column', viewport: false, remount: 'reset' },
			{ box: 'column', viewport: true, remount: undefined },
		])
	})

	it('go from the page to each tab, and the tab overrides them', async () => {
		const pages = await writeDocs({
			[`${PAGE}/page.ts`]: formatPage({ box: 'ratio', startWidth: '40rem' }),
			[`${PAGE}/tab/page.ts`]: formatPage({ box: 'surface', examples: ['basic'] }),
			[`${PAGE}/tab/basic.tsx`]: example(),
		})

		const { sections } = await buildPage(`${PAGE}/tab`, {
			pages,
			parse: parseAst,
			readApi: async () => ({}),
		})

		expect(sections[0]).toMatchObject({ box: 'surface', startWidth: '40rem' })
	})
})

describe('the API data of a tab', () => {
	it('is the data of the barrel that its page names', async () => {
		const pages = await writeDocs({
			[`${PAGE}/page.ts`]: formatPage({ api: 'primitives/thing' }),
			[`${PAGE}/tab/page.ts`]: formatPage({}),
			[`${PAGE}/tab/playground.tsx`]: playground(),
		})

		const { sections } = await buildPage(`${PAGE}/tab`, {
			pages,
			parse: parseAst,
			readApi: async (barrel) => (barrel === 'primitives/thing' ? createApi(['disabled']) : {}),
		})

		expect(sections.map(({ id }) => id)).toEqual(['playground', 'disabled'])
	})
})

describe('the parts of an example', () => {
	it('gives an example its controls and the module that wraps it', async () => {
		const controls = {
			size: { label: 'Size', start: 1 },
			loading: { label: 'Loading', start: true },
		}

		const model = await build({
			source: {
				wrap: 'provider',
				examples: [
					{ file: 'basic', controls },
					{ file: 'tall', wrap: ['frame', { height: 'tall' }] },
					{ file: 'short', wrap: 'frame' },
				],
			},
			files: {
				basic: example('{ loading, size }: { loading: boolean; size: number }'),
				tall: example(),
				short: example(),
				frame: example('{ children }'),
				provider: example('{ children }'),
			},
		})

		expect(model.wrap).toBe('provider')

		expect(model.sections).toMatchObject([
			{ id: 'basic', controls },
			{ id: 'tall', wrap: { file: 'frame', props: { height: 'tall' } } },
			{ id: 'short', wrap: { file: 'frame' } },
		])
	})
})

describe('a page that is not complete', () => {
	const files = { playground: playground(), 'with-icon': example() }

	const source = { examples: ['with-icon'] }

	it.for<readonly [string, Folder, string]>([
		['an example that it does not list', { files }, 'does not list with-icon'],
		[
			'a name of no file',
			{ files, source: { examples: ['with-icon', 'gone'] } },
			'names gone, which is no example and no state',
		],
		[
			'a state that its component does not take',
			{ files, source: { examples: ['with-icon', 'animated'] } },
			'names animated, which is no example and no state',
		],
		[
			'a state and no playground to show it',
			{ source: { examples: ['disabled'] }, api: createApi(['disabled']) },
			'names disabled, which is no example and no state',
		],
		[
			'a component with a controlled state and no example of it',
			{ files, source, api: createApi(['open', 'defaultOpen']) },
			'has a controlled state and no controlled.tsx',
		],
		[
			'a component whose element has a controlled state and no example of it',
			{ files, source, api: createApi([], ['input']) },
			'has a controlled state and no controlled.tsx',
		],
		[
			'a field that shows a state with no value',
			{
				files: { ...files, controlled: example() },
				source,
				api: createApi(['value', 'defaultValue', 'disabled']),
			},
			'shows disabled, and its playground starts with no value',
		],
		[
			'an example that takes a prop and has no control of it',
			{ files: { basic: example('{ loading }') }, source: { examples: ['basic'] } },
			'basic.tsx takes loading',
		],
		[
			'a control of no prop',
			{
				files: { basic: example() },
				source: { examples: [{ file: 'basic', controls: { gone: { label: '', start: 0 } } }] },
			},
			'its controls set gone',
		],
		[
			'a wrap that is no file',
			{ files, source: { ...source, wrap: 'gone' } },
			'wraps in gone, which is no file',
		],
		[
			'a playground of a component with no API data',
			{ files, source, api: {} },
			'has a playground of Thing, which has no API',
		],
	])('throws for %s', async ([, folder, message]) => {
		await expect(build({ api: createApi([]), ...folder })).rejects.toThrow(message)
	})

	it('takes a playground of a field that starts at a value', async () => {
		const field = {
			files: {
				controlled: example(),
				playground: playground('<Thing defaultValue="A" />'),
			},
			api: createApi(['value', 'defaultValue', 'disabled']),
		}

		expect(await ids(field)).toEqual(['playground', 'controlled', 'disabled'])
	})
})

describe('the source of a page', () => {
	it('is read again after an edit', async () => {
		const pages = await writeDocs({
			[`${PAGE}/page.ts`]: formatPage({ examples: ['a', 'b'] }),
			[`${PAGE}/a.tsx`]: example(),
			[`${PAGE}/b.tsx`]: example(),
		})

		const context = { pages, parse: parseAst, readApi: async () => ({}) }

		await buildPage(PAGE, context)

		const file = path.join(pages, PAGE, 'page.ts')

		await writeFile(file, formatPage({ examples: ['b', 'a'] }))

		// The clock of the file system can give the two writes one time.
		await utimes(file, 0, 1)

		const { sections } = await buildPage(PAGE, context)

		expect(sections.map(({ id }) => id)).toEqual(['b', 'a'])
	})
})

describe('a page that is a function', () => {
	it('runs on each read, so it sees an edit to a file that it reads', async () => {
		const pages = await writeDocs({
			[`${PAGE}/page.ts`]: `import { readdirSync } from 'node:fs'

export default () => ({
	examples: readdirSync(import.meta.dirname).flatMap((name) => name.endsWith('.tsx') ? [name.slice(0, -4)] : []),
})
`,
			[`${PAGE}/a.tsx`]: example(),
		})

		const context = { pages, parse: parseAst, readApi: async () => ({}) }

		await buildPage(PAGE, context)

		await writeFile(path.join(pages, PAGE, 'b.tsx'), example())

		const { sections } = await buildPage(PAGE, context)

		expect(sections.map(({ id }) => id)).toEqual(['a', 'b'])
	})
})

describe('the route module of a page', () => {
	/** The route module of `folder` in a page with one tab. */
	async function format(folder: string) {
		const pages = await writeDocs({
			[`${PAGE}/page.ts`]: formatPage({ api: PAGE, tabs: ['Thing', 'Tab'] }),
			[`${PAGE}/with-icon.tsx`]: example(),
			[`${PAGE}/tab/page.ts`]: formatPage({ examples: ['basic'] }),
			[`${PAGE}/tab/basic.tsx`]: example(),
		})

		return formatRoute(folder, '/docs/kit', { pages, parse: parseAst })
	}

	it('imports its model, its examples, and its API data, and loads its code later', async () => {
		const route = await format(PAGE)

		expect(route).toContain('import model from "virtual:docs/page/components/thing"')

		expect(route).toContain("import Module0 from './with-icon.tsx'")

		expect(route).toContain('const modules = { "with-icon": Module0 }')

		expect(route).toContain('import api from "virtual:docs/api/components/thing"')

		expect(route).toContain('api={api}')

		expect(route).toContain('import("virtual:docs/code/components/thing")')
	})

	it('gives a tab no API data, because its page has the reference', async () => {
		expect(await format(`${PAGE}/tab`)).not.toContain('api')
	})
})
