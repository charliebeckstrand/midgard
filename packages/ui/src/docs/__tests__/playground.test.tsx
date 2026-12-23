import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentType, ReactElement } from 'react'
import { useState } from 'react'
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router'
import { parseAst } from 'vite'
import { describe, expect, it, onTestFinished } from 'vitest'
import { attach } from '../../__tests__/helpers/attach.ts'
import { installControlledObserver } from '../../__tests__/helpers/controlled-intersection.ts'
import { deferred } from '../../__tests__/helpers/deferred.ts'
import { hydrate, serverMarkup } from '../../__tests__/helpers/hydrate.tsx'
import { getSlot } from '../../__tests__/helpers/slot-queries.ts'
import { stubIdle } from '../../__tests__/helpers/stub-idle.ts'
import { highlight } from '../../__tests__/mocks/shiki.ts'
import { writeRootDensity } from '../../core/density/steps.ts'
import type { Edits, Values } from '../kit/example/example-playground-fields.ts'
import type { Remount } from '../kit/example/example-remount.tsx'
import { DocsPage, loadCode } from '../kit/page.tsx'
import { FIELDS_ATTRIBUTE, PICKS_CLASS } from '../kit/picks-marks.ts'
import type { BarrelApi } from '../plugin/api.ts'
import type { ExampleCode } from '../plugin/examples.ts'
import { readModule } from '../plugin/examples.ts'
import { buildFields } from '../plugin/fields.ts'
import type { Section } from '../plugin/page-model.ts'
import type { FieldOptions } from '../plugin/page-source.ts'
import type { PlaygroundSource } from '../plugin/playground-source.ts'
import { readPlayground } from '../plugin/playground-source.ts'

// The fields of a playground. A prop whose type is a union of literals gets a
// list, a number prop whose default is a number gets a number field, and a
// prop that `add` names gets a text or a number field. A responsive prop gets
// a list of its values, and its default for each breakpoint is the first option.
// The value in the source of the playground is the start of its field.

const API: BarrelApi = {
	Thing: {
		name: 'Thing',
		props: [
			{ name: 'defaultCount', type: 'number', default: '3', defaultValue: 3 },
			{
				name: 'defaultOpen',
				type: 'boolean',
				values: [false, true],
				default: 'false',
				defaultValue: false,
			},
			{
				name: 'disabled',
				type: 'boolean',
				values: [false, true],
				default: 'false',
				defaultValue: false,
			},
			{ name: 'label', type: 'string', default: "'Thing'", defaultValue: 'Thing' },
			{ name: 'max', type: 'number', default: '100', defaultValue: 100 },
			{
				name: 'orientation',
				type: 'Responsive<Orientation>',
				values: ['horizontal', 'vertical'],
				responsive: true,
				default: 'THING_ORIENTATION',
				defaultValue: { initial: 'vertical', sm: 'horizontal' },
			},
			{ name: 'open', type: 'boolean', values: [false, true] },
			{ name: 'page', type: 'number' },
		],
		events: [],
	},
}

/** The `playground.tsx` of a page: what the docs plugin reads in it, and its live copy. */
type TestPlayground = {
	source: PlaygroundSource
	code: ExampleCode
	Component: ComponentType<Record<string, unknown>>
}

/**
 * A playground that returns `jsx` and takes `params`, as the docs plugin gives
 * it. The instance shows the props of the `Thing` and of the `Part` of its
 * source, with the edits of the fields.
 */
function createPlayground(jsx: string, params = ''): TestPlayground {
	const code = `import { Part, Thing } from 'ui/thing'

export default function ThingPlayground(${params}) {
	return ${jsx}
}
`

	const module = readModule(parseAst(code, { lang: 'tsx' }), code, '/pages/thing/playground.tsx')

	if (!module) throw new Error('the source has no default export')

	const source = readPlayground(module)

	const { values, slots } = source

	return {
		source,
		code: {
			code,
			slots,
			highlight: {
				html: `<pre class="shiki"><code>${jsx}</code></pre>`,
				bg: '#0d1117',
				type: 'dark',
			},
		},
		Component({ __edits, ...parameters }) {
			const edits = __edits as Edits

			const props = {
				...values.Thing,
				...edits.Thing,
				...values.Part,
				...edits.Part,
				...parameters,
			}

			return <output data-testid="instance">{JSON.stringify(props)}</output>
		},
	}
}

/** A page that shows `of` in `section`. */
function SectionPage({
	of: { code, Component },
	...section
}: Omit<Section, 'file' | 'files'> & { of: TestPlayground }) {
	// The page keeps one code module, as a route module does.
	const [codes] = useState(() => loadCode(async () => ({ default: { playground: code } })))

	return (
		<DocsPage
			sections={[{ ...section, file: 'playground', files: ['playground.tsx'] }]}
			modules={{ playground: Component }}
			code={codes}
		/>
	)
}

/**
 * A page that shows the playground `of` with the fields that `api` and
 * `options` give. The fields are a copy from JSON, as the browser gets them.
 */
function PlaygroundPage({
	of,
	api,
	...options
}: FieldOptions & { of: TestPlayground; api: BarrelApi }) {
	return (
		<SectionPage
			of={of}
			id="playground"
			title="Playground"
			fields={JSON.parse(JSON.stringify(buildFields(api, of.source, options)))}
		/>
	)
}

/** A page that shows the playground `of` in its disabled state. */
function DisabledPage({ of, remount }: { of: TestPlayground; remount?: Remount }) {
	return (
		<SectionPage
			of={of}
			id="disabled"
			title="Disabled"
			edits={{ Thing: { disabled: true } }}
			remount={remount}
		/>
	)
}

const ThingPlayground = createPlayground('<Thing />')

// The address of the window before each case.
const { href: START_HREF } = window.location

/** Gives the window its address back after the case, because a pick of a playground replaces it. */
function restoreAddress() {
	onTestFinished(() => window.history.replaceState(null, '', START_HREF))
}

/** Sets the address of the window to `path` for the case. */
function visit(path: string) {
	restoreAddress()

	window.history.replaceState(window.history.state, '', path)
}

/** Renders `element` in a router, as a page of the docs renders a playground. */
function renderInRouter(element: ReactElement) {
	restoreAddress()

	return render(element, { wrapper: MemoryRouter })
}

/** The props that the instance renders with. */
function instanceProps(): Values {
	return JSON.parse(screen.getByTestId('instance').textContent ?? '{}')
}

describe('Playground', () => {
	it('gives a number field to a number prop whose default is a number, and none to a start state', () => {
		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		const max = screen.getByRole('spinbutton', { name: 'Max' })

		expect(max).toHaveProperty('value', '100')

		expect(screen.queryByRole('spinbutton', { name: 'Default count' })).toBeNull()

		expect(screen.queryByRole('spinbutton', { name: 'Page' })).toBeNull()

		expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull()

		// The default renders when the prop is omitted, so the instance gets no prop.
		expect(instanceProps()).toEqual({})

		fireEvent.change(max, { target: { value: '50' } })

		expect(instanceProps()).toEqual({ max: 50 })
	})

	it('gives a start state a field only when `values` or `add` names it', () => {
		const { unmount } = renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		expect(screen.queryByRole('combobox', { name: 'Default open' })).toBeNull()

		unmount()

		renderInRouter(
			<PlaygroundPage of={ThingPlayground} api={API} values={{ defaultOpen: [false, true] }} />,
		)

		fireEvent.click(screen.getByRole('combobox', { name: 'Default open' }))

		fireEvent.click(screen.getByRole('option', { name: 'On' }))

		expect(instanceProps()).toEqual({ defaultOpen: true })

		cleanup()

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} add={['defaultCount']} />)

		expect(screen.getByRole('spinbutton', { name: 'Default count' })).toHaveValue(3)
	})

	it('gives no field to a prop with a start state, as `open` with `defaultOpen`', () => {
		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		expect(screen.queryByRole('combobox', { name: 'Open' })).toBeNull()

		expect(screen.getByRole('combobox', { name: 'Disabled' })).toBeDefined()
	})

	it('gives a field to each prop that `add` names, at the value in the source', () => {
		const Playground = createPlayground('<Thing label=\'Say "hi"\' page={2} />')

		renderInRouter(<PlaygroundPage of={Playground} api={API} add={['label', 'page']} />)

		expect(screen.getByRole('textbox', { name: 'Label' })).toHaveProperty('value', 'Say "hi"')

		expect(screen.getByRole('spinbutton', { name: 'Page' })).toHaveProperty('value', '2')

		expect(instanceProps()).toEqual({ label: 'Say "hi"', page: 2 })
	})

	it('gives a number field the range that `ranges` gives, in the place of the tags', () => {
		const api: BarrelApi = {
			Thing: {
				name: 'Thing',
				props: [
					{
						name: 'max',
						type: 'number',
						default: '100',
						defaultValue: 100,
						minimum: 0,
						maximum: 1000,
					},
				],
				events: [],
			},
		}

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={api} ranges={{ max: { min: 10 } }} />)

		const max = screen.getByRole('spinbutton', { name: 'Max' })

		expect(max.getAttribute('min')).toBe('10')

		expect(max.getAttribute('max')).toBe('1000')

		expect(max.getAttribute('step')).toBe('10')

		cleanup()

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={api} ranges={{ max: { max: 500 } }} />)

		expect(screen.getByRole('spinbutton', { name: 'Max' }).getAttribute('max')).toBe('500')
	})

	it('throws for a range of a prop with no number field', () => {
		expect(() =>
			buildFields(API, ThingPlayground.source, { ranges: { label: { min: 1 } } }),
		).toThrow('the prop label has a range but no number field')
	})

	it('steps a number field on a grid that holds its default, so the steppers go back to it', () => {
		const api: BarrelApi = {
			Thing: {
				name: 'Thing',
				props: [
					{
						name: 'max',
						type: 'number',
						default: '1.5',
						defaultValue: 1.5,
						minimum: 1,
						maximum: 4,
					},
				],
				events: [],
			},
		}

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={api} />)

		const max = screen.getByRole('spinbutton', { name: 'Max' })

		expect(max.getAttribute('step')).toBe('0.5')

		fireEvent.click(screen.getByRole('button', { name: 'Increase' }))

		expect(instanceProps()).toEqual({ max: 2 })

		fireEvent.click(screen.getByRole('button', { name: 'Decrease' }))

		// The default renders when the prop is omitted, so the instance gets no prop.
		expect(instanceProps()).toEqual({})
	})

	it.for([
		[1000, '100'],
		[250, '50'],
		[60, '10'],
		[-60, '10'],
		[25, '5'],
		[5, '1'],
		[0, '1'],
		[1284, '1'],
	] as const)('steps a number field that starts at %i by %s', ([page, step]) => {
		const Playground = createPlayground(`<Thing page={${page}} />`)

		renderInRouter(<PlaygroundPage of={Playground} api={API} add={['page']} />)

		expect(screen.getByRole('spinbutton', { name: 'Page' }).getAttribute('step')).toBe(step)
	})

	it('steps a number field on the grid of the value in the source', () => {
		const Playground = createPlayground('<Thing page={2.5} />')

		renderInRouter(<PlaygroundPage of={Playground} api={API} add={['page']} />)

		expect(screen.getByRole('spinbutton', { name: 'Page' }).getAttribute('step')).toBe('0.5')
	})

	it('steps a number field on the grid of the `min` that a range gives', () => {
		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} ranges={{ max: { min: 0.5 } }} />)

		expect(screen.getByRole('spinbutton', { name: 'Max' }).getAttribute('step')).toBe('0.5')
	})

	it('omits the prop of an empty field, and shows its default as the placeholder', () => {
		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} add={['label']} />)

		const label = screen.getByRole('textbox', { name: 'Label' })

		expect(label).toHaveProperty('value', 'Thing')

		expect(label.getAttribute('placeholder')).toBe('Thing')

		fireEvent.change(label, { target: { value: 'Box' } })

		expect(instanceProps()).toEqual({ label: 'Box' })

		fireEvent.change(label, { target: { value: '' } })

		expect(instanceProps()).toEqual({})
	})

	it('gives an empty field with no default no placeholder', () => {
		const Playground = createPlayground('<Thing page={2} />')

		renderInRouter(<PlaygroundPage of={Playground} api={API} add={['page']} />)

		const page = screen.getByRole('spinbutton', { name: 'Page' })

		fireEvent.change(page, { target: { value: '' } })

		expect(page.getAttribute('placeholder')).toBeNull()

		expect(instanceProps()).toEqual({})
	})

	it('keeps the value in the source for an empty field of a required prop, and shows it as the placeholder', () => {
		const api: BarrelApi = {
			Thing: {
				name: 'Thing',
				props: [{ name: 'page', type: 'number', required: true }],
				events: [],
			},
		}

		const Playground = createPlayground('<Thing page={2} />')

		renderInRouter(<PlaygroundPage of={Playground} api={api} add={['page']} />)

		const page = screen.getByRole('spinbutton', { name: 'Page' })

		fireEvent.change(page, { target: { value: '' } })

		expect(page).toHaveProperty('value', '')

		expect(page.getAttribute('placeholder')).toBe('2')

		expect(instanceProps()).toEqual({ page: 2 })
	})

	it('gives a responsive prop its default for each breakpoint as the first option, Adaptive', () => {
		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		const orientation = screen.getByRole('combobox', { name: 'Orientation' })

		expect(orientation.textContent).toContain('Adaptive')

		expect(orientation.textContent).not.toContain('from medium')

		expect(instanceProps()).toEqual({})

		fireEvent.click(orientation)

		const options = screen.getAllByRole('option')

		expect(options.map((option) => option.textContent)).toEqual([
			'AdaptiveVertical, Horizontal from mediumDefault',
			'Horizontal',
			'Vertical',
		])

		fireEvent.click(options[1] as HTMLElement)

		expect(instanceProps()).toEqual({ orientation: 'horizontal' })
	})

	it.for([
		{ required: undefined, jsx: '<Thing />', start: 'None', options: ['None', 'Off', 'On'] },
		{ required: true, jsx: '<Thing disabled />', start: 'On', options: ['Off', 'On'] },
	] as const)(
		'starts a choice field with no default at $start when required is $required',
		({ required, jsx, start, options }) => {
			const api: BarrelApi = {
				Thing: {
					name: 'Thing',
					props: [
						{
							name: 'disabled',
							type: 'boolean',
							values: [false, true],
							...(required && { required }),
						},
					],
					events: [],
				},
			}

			renderInRouter(<PlaygroundPage of={createPlayground(jsx)} api={api} />)

			const field = screen.getByRole('combobox', { name: 'Disabled' })

			expect(field).toHaveTextContent(start)

			fireEvent.click(field)

			const names = screen
				.getAllByRole('option')
				.map((option) => option.textContent?.replace('Default', ''))

			expect(names).toEqual(options)
		},
	)

	it('shows each value that is not the start as an attribute in the code', async () => {
		const Playground = createPlayground('<Thing label="A" />')

		const { container } = renderInRouter(
			<PlaygroundPage of={Playground} api={API} add={['label']} />,
		)

		fireEvent.change(screen.getByRole('textbox', { name: 'Label' }), {
			target: { value: 'Say "hi"' },
		})

		fireEvent.change(screen.getByRole('spinbutton', { name: 'Max' }), {
			target: { value: '50' },
		})

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		await waitFor(() =>
			expect(panel.textContent).toContain('return <Thing label={"Say \\"hi\\""} max={50} />'),
		)
	})

	it('starts a choice field at the value in the source, and removes the attribute for the default', async () => {
		const Playground = createPlayground('<Thing orientation="horizontal" disabled />')

		const { container } = renderInRouter(<PlaygroundPage of={Playground} api={API} />)

		const orientation = screen.getByRole('combobox', { name: 'Orientation' })

		expect(orientation.textContent).toBe('Horizontal')

		expect(instanceProps()).toEqual({ orientation: 'horizontal', disabled: true })

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		fireEvent.click(orientation)

		fireEvent.click(screen.getByRole('option', { name: 'Vertical' }))

		expect(instanceProps()).toEqual({ orientation: 'vertical', disabled: true })

		await waitFor(() =>
			expect(panel.textContent).toContain('return <Thing orientation="vertical" disabled />'),
		)

		fireEvent.click(orientation)

		fireEvent.click(screen.getByRole('option', { name: /^Adaptive/ }))

		// The instance renders the default, because it gets no prop.
		expect(instanceProps()).toEqual({ disabled: true })

		await waitFor(() => expect(panel.textContent).toContain('return <Thing disabled />'))
	})

	it('gives the default of the scope only to a prop whose values are all density steps', () => {
		const api: BarrelApi = {
			Thing: {
				name: 'Thing',
				props: [
					{ name: 'gap', type: 'Gap', values: ['none', 'sm', 'md'] },
					{ name: 'size', type: 'DensityStep', values: ['sm', 'md', 'lg'] },
				],
				events: [],
			},
		}

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={api} />)

		expect(screen.getByRole('combobox', { name: 'Gap' })).toHaveTextContent('None')

		expect(screen.getByRole('combobox', { name: 'Size' })).toHaveTextContent('Medium')
	})

	it('sets the parameter of a playground that reads the value by name', async () => {
		const Playground = createPlayground(
			'<Thing max={max}>{max}</Thing>',
			'{ max = 60 }: { max?: number }',
		)

		const { container } = renderInRouter(<PlaygroundPage of={Playground} api={API} />)

		const max = screen.getByRole('spinbutton', { name: 'Max' })

		expect(max).toHaveProperty('value', '60')

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		// A parameter takes the default of the prop too, because the source has a default of its own.
		fireEvent.change(max, { target: { value: '100' } })

		expect(instanceProps()).toMatchObject({ max: 100 })

		await waitFor(() =>
			expect(panel.textContent).toContain('ThingPlayground({ max = 100 }: { max?: number })'),
		)

		// An omitted parameter takes the default in the source. So the code is the
		// source again, and the panel shows the highlight of the build.
		fireEvent.change(max, { target: { value: '' } })

		expect(max).toHaveAttribute('placeholder', '60')

		await waitFor(() => expect(panel.textContent).toBe('{max}'))
	})

	it('gives the fields the props of the component that the page names', () => {
		const part = { name: 'size', type: 'number', default: '1', defaultValue: 1 }

		const api: BarrelApi = { ...API, Part: { name: 'Part', props: [part], events: [] } }

		renderInRouter(
			<PlaygroundPage
				of={createPlayground('<Thing><Part /></Thing>')}
				api={api}
				component="Part"
			/>,
		)

		expect(screen.queryByRole('spinbutton', { name: 'Max' })).toBeNull()

		expect(screen.getByRole('spinbutton', { name: 'Size' })).toHaveValue(1)
	})

	// The build highlights the file of the playground. A field changes the code
	// that "Show code" shows, so the worker highlights that code before the panel
	// opens, and the panel never shows plain code.
	it('opens "Show code" when the printed code is highlighted, and keeps the old code until the new code is', async ({
		signal,
	}) => {
		const first = deferred<string>()

		const calls = highlight.mock.calls.length

		highlight.mockImplementationOnce(() => first.promise)

		const Playground = createPlayground('<Thing />')

		const { container } = renderInRouter(
			<PlaygroundPage of={Playground} api={API} add={['label']} />,
		)

		fireEvent.change(screen.getByRole('textbox', { name: 'Label' }), {
			target: { value: 'Highlight first' },
		})

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		// The code module is loaded, and the highlight is in flight.
		await waitFor(() =>
			expect(highlight).toHaveBeenCalledWith(
				expect.stringContaining('return <Thing label="Highlight first" />'),
				'tsx',
				expect.any(String),
			),
		)

		expect(container.querySelector('[data-slot="collapse-panel"]')).toBeNull()

		first.resolve('<pre class="shiki"><code>first</code></pre>')

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		expect(panel.querySelector('pre.shiki')?.textContent).toBe('first')

		const second = deferred<string>()

		signal.throwIfAborted()

		highlight.mockImplementationOnce(() => second.promise)

		fireEvent.change(screen.getByRole('spinbutton', { name: 'Max' }), { target: { value: '7' } })

		await waitFor(() =>
			expect(highlight).toHaveBeenCalledWith(
				expect.stringContaining('return <Thing label="Highlight first" max={7} />'),
				'tsx',
				expect.any(String),
			),
		)

		// The block keeps the highlighted code of the last props, and shows no plain code.
		expect(panel.querySelector('pre.shiki')?.textContent).toBe('first')

		second.resolve('<pre class="shiki"><code>second</code></pre>')

		await waitFor(() => expect(panel.querySelector('pre.shiki')?.textContent).toBe('second'))

		const third = deferred<string>()

		signal.throwIfAborted()

		highlight.mockImplementationOnce(() => third.promise)

		fireEvent.change(screen.getByRole('spinbutton', { name: 'Max' }), { target: { value: '8' } })

		await waitFor(() => expect(highlight).toHaveBeenCalledTimes(calls + 3))

		// A close shows no code, so it does not wait for the highlight in flight.
		const hide = screen.getByRole('button', { name: 'Hide code' })

		fireEvent.click(hide)

		expect(hide).toBeCollapsed()

		third.resolve('<pre class="shiki"><code>third</code></pre>')
	})

	it.for([
		[
			'a value that its field does not have',
			'<Thing orientation="diagonal" />',
			{},
			'gives the prop orientation no value of its field',
		],
		['a computed value', '<Thing max={getMax()} />', {}, 'computes the prop max'],
		[
			'no element of the component of the page',
			'<Part />',
			{ component: 'Thing' },
			'has no element Thing',
		],
		['no prop that `omit` names', '<Thing />', { omit: ['gone'] }, 'has no prop gone'],
		['no prop that `values` names', '<Thing />', { values: { gone: [1] } }, 'has no prop gone'],
		['no prop that `add` names', '<Thing />', { add: ['gone'] }, 'has no prop gone'],
		[
			'a prop that `add` names and that takes no text',
			'<Thing />',
			{ add: ['load'] },
			'the prop load is a () => void',
		],
	] as const)('throws for a playground with %s', ([, jsx, options, message]) => {
		const api: BarrelApi = {
			Thing: {
				name: 'Thing',
				props: [...(API.Thing?.props ?? []), { name: 'load', type: '() => void' }],
				events: [],
			},
		}

		expect(() => buildFields(api, createPlayground(jsx).source, options)).toThrow(message)
	})

	it('keeps a code word in lowercase, in the field and in its options', () => {
		const api: BarrelApi = {
			Thing: {
				name: 'Thing',
				props: [
					{
						name: 'role',
						type: "'dialog' | 'alertdialog'",
						values: ['dialog', 'alertdialog'],
						default: "'alertdialog'",
						defaultValue: 'alertdialog',
					},
				],
				events: [],
			},
		}

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={api} />)

		const field = screen.getByRole('combobox', { name: 'Role' })

		expect(field).toHaveTextContent('alertdialog')

		fireEvent.click(field)

		expect(screen.getByRole('option', { name: /^alertdialog/ })).toBeInTheDocument()
	})

	// A value with no word, such as `16/9`, is code. On a right-to-left page
	// with no `dir`, it shows as `9/16`.
	it('keeps a value with no word left to right, in the field and in its options', () => {
		const api: BarrelApi = {
			Thing: {
				name: 'Thing',
				props: [
					{
						name: 'ratio',
						type: 'string',
						values: ['16/9', '4/3'],
						default: "'16/9'",
						defaultValue: '16/9',
					},
				],
				events: [],
			},
		}

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={api} />)

		const field = screen.getByRole('combobox', { name: 'Ratio' })

		fireEvent.click(field)

		const values = [field, ...screen.getAllByRole('option')].map((element) =>
			element.querySelector('[translate="no"]'),
		)

		expect(values.map((value) => value?.textContent)).toEqual(['16/9', '16/9', '4/3'])

		for (const value of values) expect(value?.getAttribute('dir')).toBe('ltr')
	})

	it('hides the field of a prop with a `@media` tag on other devices', () => {
		const api: BarrelApi = {
			Thing: {
				name: 'Thing',
				props: [
					{
						name: 'hover',
						type: 'boolean',
						values: [false, true],
						default: 'false',
						media: 'hover',
					},
					{
						name: 'sheet',
						type: 'boolean',
						values: [false, true],
						default: 'true',
						media: 'phone',
					},
					{ name: 'striped', type: 'boolean', values: [false, true], default: 'false' },
				],
				events: [],
			},
		}

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={api} />)

		// jsdom matches no media query, so the test reads the class of each field.
		const field = (name: string) =>
			screen.getByRole('combobox', { name }).closest('[data-slot=listbox]')?.className

		expect(field('Sheet')).toContain('sm:hidden [@media(hover:hover)]:hidden')

		expect(field('Hover')).toContain('[@media(hover:none)]:hidden')

		expect(field('Striped')).not.toContain('hidden')
	})

	it('gives a size field the step of the page only after hydration', async () => {
		// A size prop with no default tag starts at the step of the page.
		const thing = API.Thing

		if (!thing) throw new Error('expected the API of Thing')

		const api: BarrelApi = {
			Thing: {
				...thing,
				props: [
					...thing.props,
					{ name: 'size', type: 'DensityStep', values: ['xs', 'sm', 'md', 'lg', 'xl'] },
				],
			},
		}

		// "Show code" loads its code module in idle time. The case is not about
		// that load, and the load can land after the last act of the case, when
		// no earlier case of the file loaded the module. Thus no idle callback runs.
		stubIdle()

		const element = (
			<MemoryRouter>
				<PlaygroundPage of={ThingPlayground} api={api} />
			</MemoryRouter>
		)

		// The server has no root element to read, so it renders the `md` step.
		const markup = serverMarkup(element)

		writeRootDensity(document.documentElement, 'lg')

		const { consoleError, onRecoverableError } = await act(async () =>
			hydrate(attach(markup), element),
		)

		expect(consoleError).not.toHaveBeenCalled()

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(screen.getByRole('combobox', { name: 'Size' })).toHaveTextContent('Large')

		// The root stays mounted until the case ends, so its reader sees the reset.
		// The observer of the root calls back in a microtask, so the act waits for it.
		await act(async () => writeRootDensity(document.documentElement, 'md'))
	})
})

describe('a playground that gives a prop to a part', () => {
	const PartPlayground = createPlayground('<Thing><Part /></Thing>')

	const api: BarrelApi = {
		...API,
		Part: {
			name: 'Part',
			props: [
				{
					name: 'animate',
					type: "false | 'fade' | 'slide'",
					values: [false, 'fade', 'slide'],
					default: "'fade'",
					defaultValue: 'fade',
				},
			],
			events: [],
		},
	}

	it('gives the prop a field from the API data of the part, and shows it on the part', async () => {
		const { container } = renderInRouter(
			<PlaygroundPage of={PartPlayground} api={api} add={['Part.animate']} />,
		)

		const field = screen.getByRole('combobox', { name: 'Animate' })

		fireEvent.click(field)

		fireEvent.click(screen.getByRole('option', { name: 'Slide' }))

		expect(instanceProps()).toEqual({ animate: 'slide' })

		fireEvent.change(screen.getByRole('spinbutton', { name: 'Max' }), {
			target: { value: '50' },
		})

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		await waitFor(() =>
			expect(panel.textContent).toContain(
				'return <Thing max={50}><Part animate="slide" /></Thing>',
			),
		)
	})

	it.for([
		['Thing.max', 'the prop max of Thing has the name of another field'],
		['Part.gone', 'the component Part has no prop gone'],
		['Gone.max', 'the barrel exports no component Gone'],
	] as const)('throws for the added prop %s', ([path, message]) => {
		expect(() => buildFields(api, PartPlayground.source, { add: [path] })).toThrow(message)
	})
})

// The docs plugin transforms the playground files of the pages, so these cases
// show that a field reaches the live copy.
describe('the playground of a page', () => {
	/** The route module of each page, which the docs plugin makes from its `page.ts`. */
	const pages = import.meta.glob<ComponentType>(
		'../pages/components/{aspect-ratio,heading}/page.ts',
		{ eager: true, import: 'default' },
	)

	/** Renders the page of a component. */
	function renderPage(name: string) {
		const Page = pages[`../pages/components/${name}/page.ts`]

		if (!Page) throw new Error(`no page of ${name}`)

		renderInRouter(<Page />)
	}

	/** Picks the option `option` of the field `name`. */
	function pick(name: string, option: string) {
		fireEvent.click(screen.getByRole('combobox', { name }))

		fireEvent.click(screen.getByRole('option', { name: option }))
	}

	it('starts at the value in its file, and takes the value of a field', () => {
		renderPage('heading')

		const name = 'Account settings'

		expect(screen.getByRole('heading', { name, level: 2 })).toBeInTheDocument()

		pick('Level', '3')

		expect(screen.getByRole('heading', { name, level: 3 })).toBeInTheDocument()
	})

	it('takes the value of a field that its file reads as a parameter', () => {
		renderPage('aspect-ratio')

		pick('Ratio', '4/3')

		expect(screen.getByText('4/3', { selector: 'code' })).toBeInTheDocument()
	})
})

describe('the address of a playground', () => {
	it('opens the playground with the picks of the address', () => {
		visit('/?max=50&disabled=true&orientation=horizontal')

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		expect(instanceProps()).toEqual({ max: 50, disabled: true, orientation: 'horizontal' })

		expect(screen.getByRole('spinbutton', { name: 'Max' })).toHaveProperty('value', '50')

		expect(screen.getByRole('combobox', { name: 'Disabled' })).toHaveTextContent('On')
	})

	it('gives a field its start for a parameter that is no value of the field', () => {
		visit('/?max=Infinity&disabled=yes&orientation=diagonal&page=2')

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		expect(instanceProps()).toEqual({})
	})

	it('gives a choice field with a default its start for an empty parameter', () => {
		visit('/?disabled')

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		expect(screen.getByRole('combobox', { name: 'Disabled' })).toHaveTextContent('Off')
	})

	it('writes each pick to the address, keeps the other parameters and the hash, and removes a pick of the start', () => {
		visit('/?debug#playground')

		// The router keeps the key of the entry in its state.
		window.history.replaceState({ key: 'entry' }, '')

		const { state, length } = window.history

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		fireEvent.click(screen.getByRole('combobox', { name: 'Disabled' }))

		fireEvent.click(screen.getByRole('option', { name: 'On' }))

		expect(window.location.search).toBe('?debug=&disabled=true')

		expect(window.location.hash).toBe('#playground')

		const max = screen.getByRole('spinbutton', { name: 'Max' })

		fireEvent.focus(max)

		fireEvent.change(max, { target: { value: '50' } })

		// A number field writes the address when it loses the focus.
		expect(window.location.search).toBe('?debug=&disabled=true')

		fireEvent.blur(max)

		expect(window.location.search).toBe('?debug=&disabled=true&max=50')

		// The field of `max` starts at its default.
		fireEvent.change(max, { target: { value: '100' } })

		fireEvent.blur(max)

		expect(window.location.search).toBe('?debug=&disabled=true')

		expect(instanceProps()).toEqual({ disabled: true })

		// A pick replaces the entry, so Back leaves the page. The entry keeps its
		// state, so the router finds it after Back and Forward.
		expect(window.history).toMatchObject({ state, length })
	})

	it('gives an emptied free field an empty parameter, so a link keeps the prop omitted', () => {
		visit('/')

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} add={['label']} />)

		const label = screen.getByRole('textbox', { name: 'Label' })

		fireEvent.change(label, { target: { value: '' } })

		fireEvent.blur(label)

		expect(window.location.search).toBe('?label=')

		expect(instanceProps()).toEqual({})
	})

	it('writes the address at once for a stepper of a number field, which takes no focus', () => {
		visit('/')

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		fireEvent.click(screen.getByRole('button', { name: 'Increase' }))

		expect(window.location.search).toBe('?max=110')

		expect(instanceProps()).toEqual({ max: 110 })
	})

	it('writes the clamped value of a number field when it loses the focus', () => {
		visit('/')

		renderInRouter(
			<PlaygroundPage of={ThingPlayground} api={API} ranges={{ max: { min: 0, max: 200 } }} />,
		)

		const max = screen.getByRole('spinbutton', { name: 'Max' })

		fireEvent.focus(max)

		fireEvent.change(max, { target: { value: '500' } })

		fireEvent.blur(max)

		expect(max).toHaveProperty('value', '200')

		expect(window.location.search).toBe('?max=200')
	})

	it('shows each key of a text field at once, and reads the address again after a navigation of the router', async () => {
		visit('/')

		const router = createMemoryRouter([
			{
				path: '/',
				element: <PlaygroundPage of={ThingPlayground} api={API} add={['label']} />,
			},
		])

		onTestFinished(() => router.dispose())

		render(<RouterProvider router={router} />)

		const label = screen.getByRole('textbox', { name: 'Label' })

		fireEvent.focus(label)

		fireEvent.change(label, { target: { value: 'P' } })

		fireEvent.change(label, { target: { value: 'Pl' } })

		expect(label).toHaveValue('Pl')

		// A text field writes the address when it loses the focus, because a
		// browser limits the count of address changes in a short time.
		expect(window.location.search).toBe('')

		fireEvent.blur(label)

		expect(window.location.search).toBe('?label=Pl')

		// A pick does not navigate, so the history keeps one entry for the page.
		expect(router.state.historyAction).toBe('POP')

		// A link to the page with no search, such as its sidebar item, gives
		// each field its start again.
		visit('/')

		await act(() => router.navigate('/'))

		expect(label).toHaveValue('Thing')

		expect(instanceProps()).toEqual({})
	})

	it('hydrates each field at its start, and shows the picks of the address after hydration', async () => {
		stubIdle()

		const playground = <PlaygroundPage of={ThingPlayground} api={API} />

		// The build renders the page with no address.
		const markup = serverMarkup(<MemoryRouter>{playground}</MemoryRouter>)

		visit('/?max=50')

		const observer = installControlledObserver()

		const { consoleError, onRecoverableError } = await act(async () =>
			hydrate(
				attach(markup),
				<MemoryRouter initialEntries={['/?max=50']}>{playground}</MemoryRouter>,
			),
		)

		// The example waits for its turn (`example-island.tsx`).
		expect(instanceProps()).toEqual({})

		await act(async () => observer.report(true))

		expect(consoleError).not.toHaveBeenCalled()

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(instanceProps()).toEqual({ max: 50 })
	})

	it('hydrates each field at the pick of the address on a page that the docs server rendered', async () => {
		stubIdle()

		visit('/?max=50')

		document.documentElement.classList.add(PICKS_CLASS)

		onTestFinished(() => document.documentElement.classList.remove(PICKS_CLASS))

		const page = (
			<MemoryRouter initialEntries={['/?max=50']}>
				<PlaygroundPage of={ThingPlayground} api={API} />
			</MemoryRouter>
		)

		const markup = serverMarkup(page)

		expect(markup.querySelector('[data-testid="instance"]')).toHaveTextContent('{"max":50}')

		const { consoleError, onRecoverableError } = await act(async () =>
			hydrate(attach(markup), page),
		)

		expect(consoleError).not.toHaveBeenCalled()

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(instanceProps()).toEqual({ max: 50 })
	})

	it('shows Reset while a field has a pick, and Reset puts each field and the address back', () => {
		visit('/?debug&max=50&disabled=true#playground')

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		const reset = screen.getByRole('button', { name: 'Reset' })

		reset.focus()

		fireEvent.click(reset)

		expect(instanceProps()).toEqual({})

		expect(window.location.search).toBe('?debug=')

		expect(window.location.hash).toBe('#playground')

		expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull()

		expect(screen.getByRole('link', { name: 'Playground' })).toHaveFocus()

		fireEvent.click(screen.getByRole('button', { name: 'Increase' }))

		expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument()
	})

	it('resets a field that still has the focus, as after a tap on an iPhone', () => {
		visit('/')

		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		const max = screen.getByRole('spinbutton', { name: 'Max' })

		max.focus()

		fireEvent.change(max, { target: { value: '50' } })

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		expect(window.location.search).toBe('')

		expect(max).toHaveProperty('value', '100')
	})

	it('shows no row for a playground with no field', () => {
		const api: BarrelApi = { Thing: { name: 'Thing', props: [], events: [] } }

		const { container } = renderInRouter(<PlaygroundPage of={ThingPlayground} api={api} />)

		expect(container.querySelector(`[${FIELDS_ATTRIBUTE}]`)).toBeNull()
	})

	it('names its fields in the markup, so the docs server knows its picks', () => {
		renderInRouter(<PlaygroundPage of={ThingPlayground} api={API} />)

		expect(document.querySelector(`[${FIELDS_ATTRIBUTE}]`)).toHaveAttribute(
			FIELDS_ATTRIBUTE,
			'disabled max orientation',
		)
	})
})

describe('a state of a playground', () => {
	it('renders the playground with the prop of the state, under the title of the state', () => {
		renderInRouter(<DisabledPage of={ThingPlayground} />)

		expect(instanceProps()).toEqual({ disabled: true })

		expect(screen.getByRole('heading', { name: 'Disabled' }).id).toBe('disabled')

		// A state shows no fields.
		expect(screen.queryByRole('combobox')).toBeNull()
	})

	it('mounts the instance again on Replay', () => {
		renderInRouter(<DisabledPage of={ThingPlayground} remount="replay" />)

		const first = screen.getByTestId('instance')

		fireEvent.click(screen.getByRole('button', { name: 'Replay' }))

		expect(screen.getByTestId('instance')).not.toBe(first)
	})

	it('shows the code of the playground with the prop of the state as an attribute', async () => {
		const { container } = renderInRouter(<DisabledPage of={ThingPlayground} />)

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		await waitFor(() => expect(panel.textContent).toContain('return <Thing disabled />'))
	})
})
