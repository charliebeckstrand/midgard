import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { capitalizeFirst } from '../../utilities/capitalize-first.ts'
import type { Edits, Field } from '../kit/example/example-playground-fields.ts'
import { humanize } from '../kit/humanize.ts'
import { PLAYGROUND } from '../kit/names.ts'
import type { BarrelApi, ComponentApi } from './api.ts'
import type { ExampleModule, Parser } from './examples.ts'
import { CODE, readModules, readPageImports, toPageFile } from './examples.ts'
import { buildFields } from './fields.ts'
import type { Controls, ExampleSource, FrameOptions, PageSource } from './page-source.ts'
import type { PlaygroundSource } from './playground-source.ts'
import { readPlayground } from './playground-source.ts'

// The model of a page. A `page.ts` gives what only the author knows: the order
// of the examples and the options of a frame. The folder gives the files, and
// the API data gives the fields and the states. The plugin joins the three here
// and gives the browser one list of sections, so the page renders them and
// decides nothing.

/** One example of a page, as the page renders it. */
export type Section = FrameOptions & {
	/** The id of the heading: the name of the file, such as `with-icon`, or of the state, such as `disabled`. */
	id: string
	/** The English title, such as "With icon". */
	title: string
	/** The file of the example, which is its key in the modules and in the code of the page. */
	file: string
	/**
	 * The files whose calls the Actions show: the example, then each module of
	 * `pages` that it imports. A state has none. Its instance has the file of the
	 * playground, and the Actions of that file would show the calls of both.
	 */
	files: readonly string[]
	/** The fields of a playground. */
	fields?: readonly Field[]
	/** The edits that show a state on the playground. */
	edits?: Edits
	controls?: Controls
	/** The module that wraps the instance, and its props. */
	wrap?: { file: string; props?: { readonly [prop: string]: unknown } }
}

/** A page or a tab, as the browser gets it. */
export type PageModel = {
	/** The names of the tabs. */
	tabs?: readonly string[]
	sections: readonly Section[]
	/** The file of the module that wraps the examples. */
	wrap?: string
}

/** The public id of the model of the page or the tab in a folder of `pages`. */
export const PAGE = 'virtual:docs/page/'

/** The prop that shows a state on the playground, by the id of the state, for a page with no file of it. */
const STATE_PROPS: { readonly [id: string]: string } = {
	disabled: 'disabled',
	'read-only': 'readOnly',
	animated: 'animate',
}

/** The states that a page shows with no line in its `page.ts`, when its component takes the prop. */
const OWN_STATES = ['disabled', 'read-only']

/**
 * The kinds of a state, by the name of its file (CONVENTIONS.md §13.5). A page
 * shows its states after its features, in the order of this list (§13.14).
 */
const STATES: readonly ((name: string) => boolean)[] = [
	(name) => name === 'controlled',
	(name) => name === 'disabled',
	(name) => name.startsWith('disabled-'),
	(name) => name === 'read-only',
	(name) => name === 'validation' || name === 'invalid-message',
	(name) => name === 'in-a-form' || name === 'in-a-field',
]

/** The place of a state in {@link STATES}, or -1 for a feature. */
export function rankState(name: string): number {
	return STATES.findIndex((test) => test(name))
}

/**
 * The attributes of each HTML element that give a state. The API data lists
 * only the props that `ui` declares, and a component takes the attributes of
 * its elements too.
 */
const ELEMENT_PROPS: { readonly [tag: string]: readonly string[] } = {
	button: ['disabled'],
	fieldset: ['disabled'],
	input: ['disabled', 'readOnly', 'value', 'defaultValue', 'checked', 'defaultChecked'],
	select: ['disabled', 'value', 'defaultValue'],
	textarea: ['disabled', 'readOnly', 'value', 'defaultValue'],
}

/** The props that `component` declares. A deprecated prop is not one. */
function readProps({ props }: ComponentApi): string[] {
	return props.flatMap(({ name, deprecated }) => (deprecated === undefined ? [name] : []))
}

/** Tells if `props` has the pair of the prop `name` and its first state, such as `value` with `defaultValue`. */
function hasPair(props: ReadonlySet<string>, name: string): boolean {
	return props.has(name) && props.has(`default${capitalizeFirst(name)}`)
}

/**
 * The `page.ts` of `folder`. Node runs the file, and runs it again after an
 * edit. A file that it imports runs one time, until the dev server restarts. A
 * source that is a function runs on each read. In a test, Vite loads the file in
 * the place of Node. The query tells the docs plugin that this is the source,
 * and not the route.
 */
async function readSource(pages: string, folder: string): Promise<PageSource> {
	const file = path.join(pages, folder, 'page.ts')

	const { mtimeMs } = await stat(file)

	const { default: source }: { default: PageSource | (() => PageSource) } = await import(
		/* @vite-ignore */ `${pathToFileURL(file).href}?source=${Math.round(mtimeMs)}`
	)

	return typeof source === 'function' ? source() : source
}

/** Each frame option, so that {@link toFrame} takes no other option of a source. */
const FRAME_OPTIONS: { readonly [option in keyof Required<FrameOptions>]: true } = {
	box: true,
	startWidth: true,
	viewport: true,
	page: true,
	remount: true,
}

/** The frame options in `source`. */
function toFrame(source: FrameOptions): FrameOptions {
	return Object.fromEntries(
		Object.entries(source).filter(([option]) => Object.hasOwn(FRAME_OPTIONS, option)),
	)
}

/** The source of a page or a tab, with what it takes from its folder and, for a tab, from its page. */
export type PageFolder = {
	source: PageSource
	/** The frame options of each example. A tab has the options of its page that it does not set. */
	frame: FrameOptions
	/** The barrel of the page, such as `components/button`, or `undefined` for a page of no barrel. */
	barrel: string | undefined
	/** Tells if the folder is a tab. Its page has the API reference. */
	isTab: boolean
}

/** Reads the source of the page or the tab in `folder`. */
export async function readPageFolder(pages: string, folder: string): Promise<PageFolder> {
	const page = folder.split('/').slice(0, 2).join('/')

	const isTab = page !== folder

	const source = await readSource(pages, folder)

	const parent = isTab ? await readSource(pages, page) : source

	const isBarrel = existsSync(path.join(pages, '..', '..', page, 'index.ts'))

	return {
		source,
		frame: { ...toFrame(parent), ...toFrame(source) },
		barrel: parent.api ?? (isBarrel ? page : undefined),
		isTab,
	}
}

/** The component of a playground: its name, and the props that it takes. */
type Subject = {
	playground: PlaygroundSource
	component: string
	/** The props that `ui` declares. */
	props: ReadonlySet<string>
	/** Each prop that gives a state: {@link Subject.props}, and the attributes of its elements. */
	stateProps: ReadonlySet<string>
}

/** What the sections of a page come from. */
type PageParts = PageFolder & {
	pages: string
	/** The folder of the page, relative to `pages`. */
	folder: string
	modules: ReadonlyMap<string, ExampleModule>
	/** The component of the playground, on a page with a `playground.tsx`. */
	subject: Subject | undefined
}

/** The component of the playground in `modules`, or `undefined` when the page has none. */
function readSubject(
	folder: string,
	{ playground: options }: PageSource,
	modules: ReadonlyMap<string, ExampleModule>,
	api: BarrelApi,
): Subject | undefined {
	const module = modules.get(PLAYGROUND)

	if (!module) return undefined

	const playground = readPlayground(module)

	const component = options?.component ?? playground.component

	const target = api[component]

	if (!target) throw new Error(`docs: ${folder} has a playground of ${component}, which has no API`)

	const props = readProps(target)

	return {
		playground,
		component,
		props: new Set(props),
		stateProps: new Set([
			...props,
			...(target.elements ?? []).flatMap((tag) => ELEMENT_PROPS[tag] ?? []),
		]),
	}
}

/** The section of the example in `file`. */
function toSection(
	{ pages, folder, frame, modules }: PageParts,
	file: string,
	options: FrameOptions = {},
): Section {
	const module = modules.get(file)

	if (!module) throw new Error(`docs: ${folder}/page.ts names ${file}, which is no example`)

	return {
		id: file,
		title: humanize(file),
		file,
		files: [toPageFile(pages, module.file), ...readPageImports(module.program, module.file, pages)],
		...frame,
		...toFrame(options),
	}
}

/**
 * The section of a state that no file shows: the playground, with the prop of
 * the state. The state of a field shows on its value, so a playground of a
 * field starts at one.
 */
function toState(page: PageParts, id: string, options: FrameOptions): Section {
	const { folder, subject } = page

	const prop = STATE_PROPS[id]

	if (prop === undefined || !subject?.stateProps.has(prop)) {
		throw new Error(`docs: ${folder}/page.ts names ${id}, which is no example and no state`)
	}

	const { component, playground, props } = subject

	const values = playground.values[component] ?? {}

	if (hasPair(props, 'value') && !Object.hasOwn(values, 'defaultValue')) {
		throw new Error(`docs: ${folder} shows ${id}, and its playground starts with no value`)
	}

	return {
		...toSection(page, PLAYGROUND, options),
		id,
		title: humanize(id),
		files: [],
		edits: { [component]: { [prop]: true } },
	}
}

/** Throws when `controls` does not give a control to each prop of an example, and to nothing else. */
function assertControls(
	folder: string,
	{ component }: ExampleModule,
	{ file, controls = {} }: ExampleSource,
): void {
	const [param] = component.type === 'FunctionDeclaration' ? component.params : []

	const props = (param?.type === 'ObjectPattern' ? param.properties : []).map((property) =>
		property.type === 'Property' && property.key.type === 'Identifier' ? property.key.name : '',
	)

	if (props.toSorted().join() !== Object.keys(controls).toSorted().join()) {
		throw new Error(
			`docs: ${folder}/${file}.tsx takes ${props}, and its controls set ${Object.keys(controls)}`,
		)
	}
}

/** The module that wraps an example, and its props. */
function toWrap(wrap: ExampleSource['wrap']): Section['wrap'] {
	if (wrap === undefined) return undefined

	const [file, props] = typeof wrap === 'string' ? [wrap] : wrap

	return { file, ...(props && { props }) }
}

/** The section of an example of the page: a file, or a state that the playground shows. */
function toExample(page: PageParts, example: ExampleSource): Section {
	const { file, controls } = example

	// An animation plays when the example mounts, so the frame can mount it again.
	const options = file === 'animated' ? { remount: 'replay' as const, ...example } : example

	const module = page.modules.get(file)

	if (!module) return toState(page, file, options)

	assertControls(page.folder, module, example)

	const wrap = toWrap(example.wrap)

	return {
		...toSection(page, file, options),
		...(controls && { controls }),
		...(wrap && { wrap }),
	}
}

/** The states that the page does not list: each file of one, and each of {@link OWN_STATES} that the component takes. */
function findStates(
	{ folder, modules, subject }: PageParts,
	listed: ReadonlySet<string>,
): string[] {
	const written = [...modules.keys()].filter((name) => !listed.has(name))

	const feature = written.find((name) => rankState(name) < 0)

	if (feature !== undefined) throw new Error(`docs: ${folder}/page.ts does not list ${feature}`)

	const own = OWN_STATES.filter(
		(id) => !modules.has(id) && !listed.has(id) && subject?.stateProps.has(STATE_PROPS[id] ?? ''),
	)

	return [...written, ...own]
}

/** The examples of `source`, each as an object. */
export function toExamples({ examples = [] }: PageSource): ExampleSource[] {
	return examples.map((example) => (typeof example === 'string' ? { file: example } : example))
}

/** The data that a model comes from. */
export type PageContext = {
	/** The absolute path of `pages/`. */
	pages: string
	parse: Parser
	readApi: (barrel: string) => Promise<BarrelApi>
}

/**
 * The model of the page or the tab in `folder`. It throws when the files, the
 * `page.ts`, and the API data do not agree. Examples are a file that the page
 * does not list, and a component with a controlled state and no
 * `controlled.tsx`. So the docs cannot show a page that is not complete.
 */
export async function buildPage(
	folder: string,
	{ pages, parse, readApi }: PageContext,
): Promise<PageModel> {
	const [read, modules] = await Promise.all([
		readPageFolder(pages, folder),
		readModules(path.join(pages, folder), parse),
	])

	const { source, barrel } = read

	const api = barrel === undefined ? {} : await readApi(barrel)

	const subject = readSubject(folder, source, modules, api)

	const page: PageParts = { ...read, pages, folder, modules, subject }

	const isControllable =
		subject && ['value', 'checked', 'open'].some((name) => hasPair(subject.stateProps, name))

	if (isControllable && !modules.has('controlled')) {
		throw new Error(`docs: ${folder} has a controlled state and no controlled.tsx`)
	}

	const listed = toExamples(source)

	const wraps = [source.wrap, ...listed.map(({ wrap }) => toWrap(wrap)?.file)].filter(
		(file) => file !== undefined,
	)

	for (const file of wraps) {
		if (!modules.has(file))
			throw new Error(`docs: ${folder}/page.ts wraps in ${file}, which is no file`)
	}

	const unlisted = findStates(
		page,
		new Set([PLAYGROUND, ...wraps, ...listed.map(({ file }) => file)]),
	)

	// The states come after the last feature of the list. A state that the list has before it stays there.
	const end = listed.findLastIndex(({ file }) => rankState(file) < 0) + 1

	const states = [...listed.slice(end), ...unlisted.map((file) => ({ file }))].toSorted(
		(a, b) => rankState(a.file) - rankState(b.file),
	)

	return {
		...(source.tabs && { tabs: source.tabs }),
		sections: [
			...(subject
				? [
						{
							...toSection(page, PLAYGROUND, source.playground),
							fields: buildFields(api, subject.playground, source.playground),
						},
					]
				: []),
			...[...listed.slice(0, end), ...states].map((example) => toExample(page, example)),
		],
		...(source.wrap !== undefined && { wrap: source.wrap }),
	}
}

/**
 * The route module of the page or the tab in `folder`, in the place of its
 * `page.ts`: the component of the page with its model, its examples, and its
 * API data. `kit` is the absolute path of `kit/`. The model is a module of its
 * own, because it needs the API data. React Router reads the exports of each
 * route when the dev server starts, and that would wait for the data of `ui`.
 */
export async function formatRoute(
	folder: string,
	kit: string,
	{ pages, parse }: Pick<PageContext, 'pages' | 'parse'>,
): Promise<string> {
	const [{ barrel, isTab }, modules] = await Promise.all([
		readPageFolder(pages, folder),
		readModules(path.join(pages, folder), parse),
	])

	const names = [...modules.keys()]

	const hasReference = !isTab && barrel !== undefined

	return `import { DocsPage, loadCode } from ${JSON.stringify(path.join(kit, 'page.tsx'))}
import model from ${JSON.stringify(PAGE + folder)}
${hasReference ? `import api from ${JSON.stringify(`virtual:docs/api/${barrel}`)}` : ''}
${names.map((name, index) => `import Module${index} from './${name}.tsx'`).join('\n')}

const modules = { ${names.map((name, index) => `${JSON.stringify(name)}: Module${index}`).join(', ')} }

const code = loadCode(() => import(${JSON.stringify(CODE + folder)}))

export default function Page() {
	return <DocsPage {...model} modules={modules} code={code}${hasReference ? ' api={api}' : ''} />
}
`
}
