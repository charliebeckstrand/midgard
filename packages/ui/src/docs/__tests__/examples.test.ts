// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parseAst } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { printCode } from '../kit/example/example-playground-code.ts'
import { PARAMS } from '../kit/names.ts'
import { labelPage } from '../plugin/component-events.ts'
import type { Highlight } from '../plugin/examples.ts'
import { attachMeta, loadCodes, readExample } from '../plugin/examples.ts'

// "Show code" shows the file of an example as it is. For a playground, the
// plugin finds the place of each prop in the file, so that a field can set the
// prop in the live copy and in the code.

const parse = (code: string) => parseAst(code, { lang: 'tsx' })

const highlight: Highlight = (code) => Promise.resolve({ html: code, bg: '', type: 'dark' })

/** Reads the playground of the page `page` whose default export returns `jsx` and takes `params`. */
function readSource(jsx: string, params = '', page = 'thing') {
	const code = [
		"import { Box } from './box.tsx'",
		"import { Part, Thing, ThingField } from 'ui/thing'",
		'',
		`export default function ThingPlayground(${params}) {`,
		`\treturn ${jsx}`,
		'}',
		'',
	].join('\n')

	const playground = readExample(parse(code), code, `/pages/${page}/playground.tsx`)?.playground

	if (!playground) throw new Error('the source is not a playground')

	return { ...playground, code, highlight: { html: '', bg: '', type: 'dark' as const } }
}

describe('the code of a folder', () => {
	let folder: string

	beforeAll(async () => {
		folder = path.join(await mkdtemp(path.join(tmpdir(), 'docs-examples-')), 'thing')

		await mkdir(folder)
	})

	afterAll(() => rm(path.dirname(folder), { recursive: true }))

	it('gives the source of each example, and the slots of the playground', async () => {
		const basic = 'export default function Basic() {\n\treturn <p>Basic</p>\n}\n'

		const { code: playground, slots } = readSource('<Thing max={2} />')

		const files = Object.entries({
			'basic.tsx': basic,
			'playground.tsx': playground,
			'people.tsx': 'export const people = []\n',
		}).map(([name, code]) => ({ file: path.join(folder, name), code }))

		await Promise.all(files.map(({ file, code }) => writeFile(file, code)))

		const codes = await loadCodes(
			parse,
			highlight,
			files.map(({ file }) => file),
		)

		expect(Object.keys(codes)).toEqual(['basic', 'playground'])

		expect(codes.basic).toMatchObject({ code: basic })

		expect(codes.basic).not.toHaveProperty('slots')

		expect(codes.playground).toMatchObject({ code: playground, slots })
	})
})

describe('the component of a playground', () => {
	it('is the element with the name of the page', () => {
		const jsx = '<ThingField><Part /><Thing /></ThingField>'

		expect(readSource(jsx).component).toBe('Thing')

		expect(readSource(jsx, '', 'thing-field').component).toBe('ThingField')
	})

	it('is the first element of ui when none has the name of the page', () => {
		expect(readSource('<Box><Part /><Thing /></Box>', '', 'other').component).toBe('Part')
	})

	it('throws for a playground with no element of ui', () => {
		expect(() => readSource('<Box />')).toThrow('a playground renders a component of ui')
	})
})

describe('the values in the source of a playground', () => {
	it('holds each literal, and null for a computed value', () => {
		const { values } = readSource(
			'<Thing flag size="lg" max={-2} load={getLoad()} disabled={false} label={`a`} />',
		)

		expect(values).toEqual({
			Thing: { flag: true, size: 'lg', max: -2, load: null, disabled: false, label: null },
		})
	})

	it('reads the first element of each component', () => {
		const { values } = readSource('<Thing><Part max={1} /><Part max={2} /></Thing>')

		expect(values).toEqual({ Thing: {}, Part: { max: 1 } })
	})

	it('holds the default of each parameter, and null for a parameter with none', () => {
		const { values } = readSource('<Thing max={max} />', "{ max = 2, size = 'lg', trigger }: Props")

		expect(values).toEqual({
			[PARAMS]: { max: 2, size: 'lg', trigger: null },
			Thing: { max: null },
		})
	})

	it.for(['props: Props', '{ ...props }: Props'])(
		'throws for the parameter %s, which gives no value by name',
		(params) => {
			expect(() => readSource('<Thing />', params)).toThrow(
				'a playground takes each value that it reads by name',
			)
		},
	)

	it('throws for a parameter with a computed default', () => {
		expect(() => readSource('<Thing />', '{ max = getMax() }: Props')).toThrow(
			'the default of the parameter max is a literal',
		)
	})
})

describe('the live copy of a playground', () => {
	/** The module of a playground that the browser gets. */
	function transform({ code, inserts }: ReturnType<typeof readSource>) {
		return labelPage(parse(code), code, 'thing/playground.tsx', inserts)
	}

	it('gives the first element of each component of ui the edits of its fields', () => {
		const live = transform(readSource('<Box><Thing max={1}><Part /><Part /></Thing></Box>'))

		expect(live).toContain('function ThingPlayground({ __edits }) {')

		expect(live).toContain(
			'<Box><Thing max={1} {...__edits?.["Thing"]}><Part {...__edits?.["Part"]} /><Part /></Thing></Box>',
		)
	})

	it('keeps the parameters and a type argument of the source', () => {
		const live = transform(readSource('<Thing<string> />', '{ max = 2 }: Props'))

		expect(live).toContain('function ThingPlayground({ __edits, max = 2 }: Props) {')

		expect(live).toContain('<Thing<string> {...__edits?.["Thing"]} />')
	})
})

describe('the code of a playground with edits', () => {
	it.for([
		['adds an attribute', '<Thing />', { size: 'lg' }, '<Thing size="lg" />'],
		[
			'adds two attributes in order after the last attribute',
			'<Thing<string> label="A">x</Thing>',
			{ size: 'lg', max: 50 },
			'<Thing<string> label="A" size="lg" max={50}>x</Thing>',
		],
		[
			'keeps each attribute of the source at its place',
			'<Thing size="lg" label="A" />',
			{ max: 50, size: 'sm' },
			'<Thing size="sm" label="A" max={50} />',
		],
		[
			'removes an attribute',
			'<Thing size="lg" label="A" />',
			{ size: undefined },
			'<Thing label="A" />',
		],
		['keeps each true prop short', '<Thing />', { a: true, b: false }, '<Thing a b={false} />'],
		[
			'puts a string that JSX does not read as it is in braces',
			'<Thing />',
			{ a: 'Say "hi"', b: 'A &amp; B' },
			'<Thing a={"Say \\"hi\\""} b={"A &amp; B"} />',
		],
		[
			'prints a value for each breakpoint as an object',
			'<Thing />',
			{ size: { initial: 'sm', '2xl': 'lg' } },
			"<Thing size={{ initial: 'sm', '2xl': 'lg' }} />",
		],
	] as const)('%s', ([, jsx, edits, printed]) => {
		const source = readSource(jsx)

		expect(printCode(source, { Thing: edits })).toBe(source.code.replace(jsx, printed))
	})

	it('puts an attribute on its own line when the attributes of the source are', () => {
		const source = readSource('<Thing\n\t\tlabel="A"\n\t\tsize="lg"\n\t/>')

		expect(printCode(source, { Thing: { max: 50, size: 'sm' } })).toContain(
			'<Thing\n\t\tlabel="A"\n\t\tsize="sm"\n\t\tmax={50}\n\t/>',
		)
	})

	it('keeps the white space of the attribute that it changes', () => {
		const source = readSource('<Thing\n\t\tsize="lg" label="A" />')

		expect(printCode(source, { Thing: { size: 'sm' } })).toContain(
			'<Thing\n\t\tsize="sm" label="A" />',
		)
	})

	it('edits each element at its own place', () => {
		const source = readSource('<Thing><Part label="A" /></Thing>')

		expect(printCode(source, { Part: { max: 1 }, Thing: { max: 2 } })).toContain(
			'<Thing max={2}><Part label="A" max={1} /></Thing>',
		)
	})

	it('edits the default of a parameter', () => {
		const source = readSource('<Thing />', '{ max = 2, trigger }: Props')

		expect(printCode(source, { [PARAMS]: { max: 3, trigger: 'click' } })).toContain(
			"ThingPlayground({ max = 3, trigger = 'click' }: Props)",
		)
	})
})

describe('the meta of an example', () => {
	const pages = '/pages'

	it('lists the example and each sibling .tsx module of pages that it imports', () => {
		const file = path.join(pages, 'modules', 'grid', 'editing', 'editable.tsx')

		const code = [
			"import { Grid } from 'ui/modules/grid'",
			"import { rows } from './data.ts'",
			"import { People } from './people.tsx'",
			"import { Shell } from '../../../../kit/shell.tsx'",
			'',
			'export default function Editable() {',
			'\treturn <People rows={rows} />',
			'}',
			'',
		].join('\n')

		const meta = attachMeta({ name: 'Editable' }, parse(code), file, pages)

		expect(meta).toContain(
			`files: ${JSON.stringify(['modules/grid/editing/editable.tsx', 'modules/grid/editing/people.tsx'])}`,
		)

		expect(meta).not.toContain('playground:')
	})

	it('gives a playground its component and the values in its source', () => {
		const playground = readSource('<Thing max={2} size={getSize()} />')

		const file = path.join(pages, 'thing', 'playground.tsx')

		expect(
			attachMeta({ name: 'ThingPlayground', playground }, parse(playground.code), file, pages),
		).toContain('playground: {"component":"Thing","values":{"Thing":{"max":2,"size":null}}}')
	})
})
