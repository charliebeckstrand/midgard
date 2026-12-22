import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router'
import { describe, expect, it, onTestFinished } from 'vitest'
import { attach } from '../../__tests__/helpers/attach.ts'
import { installControlledObserver } from '../../__tests__/helpers/controlled-intersection.ts'
import { deferred } from '../../__tests__/helpers/deferred.ts'
import { hydrate, serverMarkup } from '../../__tests__/helpers/hydrate.tsx'
import { getSlot } from '../../__tests__/helpers/slot-queries.ts'
import { stubIdle } from '../../__tests__/helpers/stub-idle.ts'
import { highlight } from '../../__tests__/mocks/shiki.ts'
import { writeRootDensity } from '../../core/density/steps.ts'
import { ExamplePlayground } from '../kit/example/example-playground.tsx'
import { ExampleState } from '../kit/example/example-state.tsx'
import { FIELDS_ATTRIBUTE, PICKS_CLASS } from '../kit/picks-marks.ts'
import type { BarrelApi } from '../plugin/api.ts'
import type { ExampleCode, ExampleMeta } from '../plugin/examples.ts'

// The fields of a playground. A prop whose type is a union of literals gets a
// list, a number prop whose default is a number gets a number field, and a
// prop that `free` names gets a text or a number field. A responsive prop gets
// a list of its values, and its default for each breakpoint is the first option.

type ThingProps = {
	animate?: boolean
	label?: string
	max?: number
	defaultCount?: number
	defaultOpen?: boolean
	disabled?: boolean
	open?: boolean
	page?: number
	orientation?: 'horizontal' | 'vertical' | { initial?: string; sm?: string }
}

// The source of the playground with no `{...props}`, and the place of the spread.
const SOURCE = 'return <Thing />'

const CODE: ExampleCode = {
	code: SOURCE,
	highlight: {
		html: `<pre class="shiki"><code>${SOURCE}</code></pre>`,
		bg: '#0d1117',
		type: 'dark',
	},
	spread: { index: SOURCE.indexOf(' />'), separator: ' ', order: 0 },
}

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

/** The playground module, as the docs plugin gives it: the component and its meta. */
function ThingPlayground(props: ThingProps) {
	return <output data-testid="instance">{JSON.stringify(props)}</output>
}

const meta: ExampleMeta = {
	title: 'Playground',
	id: 'playground',
	files: ['playground.tsx'],
	component: 'Thing',
	code: () => Promise.resolve(CODE),
}

Object.assign(ThingPlayground, meta)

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
function instanceProps(): ThingProps {
	return JSON.parse(screen.getByTestId('instance').textContent ?? '{}')
}

describe('ExamplePlayground', () => {
	it('gives a number field to a number prop whose default is a number, and none to a start state', () => {
		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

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

	it('gives a start state a field only when `values` or `free` names it', () => {
		const { unmount } = renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

		expect(screen.queryByRole('combobox', { name: 'Default open' })).toBeNull()

		unmount()

		renderInRouter(
			<ExamplePlayground of={ThingPlayground} api={API} values={{ defaultOpen: [false, true] }} />,
		)

		fireEvent.click(screen.getByRole('combobox', { name: 'Default open' }))

		fireEvent.click(screen.getByRole('option', { name: 'On' }))

		expect(instanceProps()).toEqual({ defaultOpen: true })
	})

	it('gives no field to a prop with a start state, as `open` with `defaultOpen`', () => {
		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

		expect(screen.queryByRole('combobox', { name: 'Open' })).toBeNull()

		expect(screen.getByRole('combobox', { name: 'Disabled' })).toBeDefined()
	})

	it('gives a field to each prop that `free` names, at the value that it gives', () => {
		renderInRouter(
			<ExamplePlayground of={ThingPlayground} api={API} free={{ label: 'Say "hi"', page: 2 }} />,
		)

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

		renderInRouter(
			<ExamplePlayground of={ThingPlayground} api={api} ranges={{ max: { min: 10 } }} />,
		)

		const max = screen.getByRole('spinbutton', { name: 'Max' })

		expect(max.getAttribute('min')).toBe('10')

		expect(max.getAttribute('max')).toBe('1000')

		expect(max.getAttribute('step')).toBe('10')
	})

	it('throws for a range of a prop with no number field', () => {
		expect(() =>
			renderInRouter(
				<ExamplePlayground of={ThingPlayground} api={API} ranges={{ label: { min: 1 } }} />,
			),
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

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={api} />)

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
		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} free={{ page }} />)

		expect(screen.getByRole('spinbutton', { name: 'Page' }).getAttribute('step')).toBe(step)
	})

	it('steps a number field on the grid of the start that `free` gives', () => {
		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} free={{ page: 2.5 }} />)

		expect(screen.getByRole('spinbutton', { name: 'Page' }).getAttribute('step')).toBe('0.5')
	})

	it('steps a number field on the grid of the `min` that a range gives', () => {
		renderInRouter(
			<ExamplePlayground of={ThingPlayground} api={API} ranges={{ max: { min: 0.5 } }} />,
		)

		expect(screen.getByRole('spinbutton', { name: 'Max' }).getAttribute('step')).toBe('0.5')
	})

	it('omits the prop of an empty field, and shows its default as the placeholder', () => {
		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} free={{ label: '' }} />)

		const label = screen.getByRole('textbox', { name: 'Label' })

		expect(label).toHaveProperty('value', '')

		expect(label.getAttribute('placeholder')).toBe('Thing')

		fireEvent.change(label, { target: { value: 'Box' } })

		expect(instanceProps()).toEqual({ label: 'Box' })

		fireEvent.change(label, { target: { value: '' } })

		expect(instanceProps()).toEqual({})
	})

	it('gives a required prop the start of its empty field, and shows the start as the placeholder', () => {
		const api: BarrelApi = {
			Thing: {
				name: 'Thing',
				props: [{ name: 'page', type: 'number', required: true }],
				events: [],
			},
		}

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={api} free={{ page: 2 }} />)

		const page = screen.getByRole('spinbutton', { name: 'Page' })

		fireEvent.change(page, { target: { value: '' } })

		expect(page).toHaveProperty('value', '')

		expect(page.getAttribute('placeholder')).toBe('2')

		expect(instanceProps()).toEqual({ page: 2 })
	})

	it('gives a responsive prop its default for each breakpoint as the first option, Adaptive', () => {
		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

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
		{ required: undefined, start: 'None', options: ['None', 'Off', 'On'] },
		{ required: true, start: 'Off', options: ['Off', 'On'] },
	] as const)(
		'starts a choice field with no default at $start when required is $required',
		({ required, start, options }) => {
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

			renderInRouter(<ExamplePlayground of={ThingPlayground} api={api} />)

			const field = screen.getByRole('combobox', { name: 'Disabled' })

			expect(field).toHaveTextContent(start)

			fireEvent.click(field)

			const names = screen
				.getAllByRole('option')
				.map((option) => option.textContent?.replace('Default', ''))

			expect(names).toEqual(options)
		},
	)

	it('shows each value that is not the default as an attribute in the code', async () => {
		const { container } = renderInRouter(
			<ExamplePlayground of={ThingPlayground} api={API} free={{ label: 'Say "hi"' }} />,
		)

		fireEvent.change(screen.getByRole('spinbutton', { name: 'Max' }), {
			target: { value: '50' },
		})

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		await waitFor(() =>
			expect(panel.textContent).toContain('return <Thing label={"Say \\"hi\\""} max={50} />'),
		)
	})

	it('puts a string with an ampersand in braces, as JSX reads a character reference in quotes', async () => {
		const { container } = renderInRouter(
			<ExamplePlayground of={ThingPlayground} api={API} free={{ label: 'A &amp; B' }} />,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		await waitFor(() => expect(panel.textContent).toContain('return <Thing label={"A &amp; B"} />'))
	})

	it('starts a choice field at the value that `start` gives, and shows it once in the code', async () => {
		const { container } = renderInRouter(
			<ExamplePlayground of={ThingPlayground} api={API} start={{ orientation: 'horizontal' }} />,
		)

		const orientation = screen.getByRole('combobox', { name: 'Orientation' })

		expect(orientation.textContent).toBe('Horizontal')

		expect(instanceProps()).toEqual({ orientation: 'horizontal' })

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		await waitFor(() =>
			expect(panel.textContent).toContain('return <Thing orientation="horizontal" />'),
		)

		fireEvent.click(orientation)

		fireEvent.click(screen.getByRole('option', { name: 'Vertical' }))

		expect(instanceProps()).toEqual({ orientation: 'vertical' })

		await waitFor(() =>
			expect(panel.textContent).toContain('return <Thing orientation="vertical" />'),
		)
	})

	// The build highlights the file of the playground. The code that "Show code"
	// shows has an attribute for each prop, so the worker highlights it before
	// the panel opens, and the panel never shows plain code.
	it('opens "Show code" when the printed code is highlighted, and keeps the old code until the new code is', async ({
		signal,
	}) => {
		const first = deferred<string>()

		const calls = highlight.mock.calls.length

		highlight.mockImplementationOnce(() => first.promise)

		const { container } = renderInRouter(
			<ExamplePlayground of={ThingPlayground} api={API} free={{ label: 'Highlight first' }} />,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		// The code module is loaded, and the highlight is in flight.
		await waitFor(() =>
			expect(highlight).toHaveBeenCalledWith(
				'return <Thing label="Highlight first" />',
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
				'return <Thing label="Highlight first" max={7} />',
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

	it('throws for a start that is not a value of its field', () => {
		expect(() =>
			renderInRouter(
				<ExamplePlayground of={ThingPlayground} api={API} start={{ orientation: 'diagonal' }} />,
			),
		).toThrow('the start of the prop orientation is not a value of its field')
	})

	it('throws for a start of a prop with no choice field', () => {
		expect(() =>
			renderInRouter(
				<ExamplePlayground
					of={ThingPlayground}
					api={API}
					omit={['orientation']}
					start={{ orientation: 'horizontal' }}
				/>,
			),
		).toThrow('the prop orientation has a start but no choice field')

		expect(() =>
			renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} start={{ max: 50 }} />),
		).toThrow('the prop max has a start but no choice field')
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

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={api} />)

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

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={api} />)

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

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={api} />)

		// jsdom matches no media query, so the test reads the class of each field.
		const field = (name: string) =>
			screen.getByRole('combobox', { name }).closest('[data-slot=listbox]')?.className

		expect(field('Sheet')).toContain('sm:hidden [@media(hover:hover)]:hidden')

		expect(field('Hover')).toContain('[@media(hover:none)]:hidden')

		expect(field('Striped')).not.toContain('hidden')
	})
})

describe('a playground that gives a prop to a part', () => {
	// The source with no spread and no attribute of the part: `return <Thing><Part /></Thing>`.
	const source = 'return <Thing><Part /></Thing>'

	const code: ExampleCode = {
		code: source,
		highlight: { html: `<pre class="shiki"><code>${source}</code></pre>`, bg: '', type: 'dark' },
		spread: { index: source.indexOf('>'), separator: ' ', order: 0 },
		parts: { animate: { index: source.indexOf(' />'), separator: ' ', order: 1 } },
	}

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

	function PartPlayground(props: ThingProps) {
		return <output data-testid="instance">{JSON.stringify(props)}</output>
	}

	Object.assign(PartPlayground, {
		...meta,
		parts: { animate: 'Part' },
		code: () => Promise.resolve(code),
	})

	it('gives the prop a field from the API data of the part, and shows it on the part', async () => {
		const { container } = renderInRouter(<ExamplePlayground of={PartPlayground} api={api} />)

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

	it('throws for a prop of a part that has the name of a prop of the component', () => {
		const clash: BarrelApi = {
			...api,
			Part: { name: 'Part', props: [API.Thing?.props[2] ?? { name: 'disabled' }], events: [] },
		}

		Object.assign(PartPlayground, { parts: { disabled: 'Part' } })

		try {
			expect(() => renderInRouter(<ExamplePlayground of={PartPlayground} api={clash} />)).toThrow(
				'docs: the prop disabled of Part cannot get a field of its own',
			)
		} finally {
			Object.assign(PartPlayground, { parts: { animate: 'Part' } })
		}
	})

	it('throws for a part with no such prop', () => {
		expect(() => renderInRouter(<ExamplePlayground of={PartPlayground} api={API} />)).toThrow(
			'docs: the barrel exports no component Part with the prop animate',
		)
	})
})

describe('the address of a playground', () => {
	it('opens the playground with the picks of the address', () => {
		visit('/?max=50&disabled=true&orientation=horizontal')

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

		expect(instanceProps()).toEqual({ max: 50, disabled: true, orientation: 'horizontal' })

		expect(screen.getByRole('spinbutton', { name: 'Max' })).toHaveProperty('value', '50')

		expect(screen.getByRole('combobox', { name: 'Disabled' })).toHaveTextContent('On')
	})

	it('gives a field its start for a parameter that is no value of the field', () => {
		visit('/?max=Infinity&disabled=yes&orientation=diagonal&page=2')

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

		expect(instanceProps()).toEqual({})
	})

	it('gives a choice field with a default its start for an empty parameter', () => {
		visit('/?disabled')

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

		expect(screen.getByRole('combobox', { name: 'Disabled' })).toHaveTextContent('Off')
	})

	it('writes each pick to the address, keeps the other parameters and the hash, and removes a pick of the start', () => {
		visit('/?debug#playground')

		// The router keeps the key of the entry in its state.
		window.history.replaceState({ key: 'entry' }, '')

		const { state, length } = window.history

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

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

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} free={{ label: 'Thing' }} />)

		const label = screen.getByRole('textbox', { name: 'Label' })

		fireEvent.change(label, { target: { value: '' } })

		fireEvent.blur(label)

		expect(window.location.search).toBe('?label=')

		expect(instanceProps()).toEqual({})
	})

	it('writes the address at once for a stepper of a number field, which takes no focus', () => {
		visit('/')

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

		fireEvent.click(screen.getByRole('button', { name: 'Increase' }))

		expect(window.location.search).toBe('?max=110')

		expect(instanceProps()).toEqual({ max: 110 })
	})

	it('writes the clamped value of a number field when it loses the focus', () => {
		visit('/')

		renderInRouter(
			<ExamplePlayground of={ThingPlayground} api={API} ranges={{ max: { min: 0, max: 200 } }} />,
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
				element: <ExamplePlayground of={ThingPlayground} api={API} free={{ label: '' }} />,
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

		expect(label).toHaveValue('')

		expect(instanceProps()).toEqual({})
	})

	it('hydrates each field at its start, and shows the picks of the address after hydration', async () => {
		stubIdle()

		const playground = <ExamplePlayground of={ThingPlayground} api={API} />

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
				<ExamplePlayground of={ThingPlayground} api={API} />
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

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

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

		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

		const max = screen.getByRole('spinbutton', { name: 'Max' })

		max.focus()

		fireEvent.change(max, { target: { value: '50' } })

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		expect(window.location.search).toBe('')

		expect(max).toHaveProperty('value', '100')
	})

	it('shows no row for a playground with no field', () => {
		const api: BarrelApi = { Thing: { name: 'Thing', props: [], events: [] } }

		const { container } = renderInRouter(<ExamplePlayground of={ThingPlayground} api={api} />)

		expect(container.querySelector(`[${FIELDS_ATTRIBUTE}]`)).toBeNull()
	})

	it('names its fields in the markup, so the docs server knows its picks', () => {
		renderInRouter(<ExamplePlayground of={ThingPlayground} api={API} />)

		expect(document.querySelector(`[${FIELDS_ATTRIBUTE}]`)).toHaveAttribute(
			FIELDS_ATTRIBUTE,
			'disabled max orientation',
		)
	})
})

describe('ExampleState', () => {
	it('renders the playground with the prop of the state, under the title of the state', () => {
		renderInRouter(<ExampleState of={ThingPlayground} state="disabled" />)

		expect(instanceProps()).toEqual({ disabled: true })

		expect(screen.getByRole('heading', { name: 'Disabled' }).id).toBe('disabled')

		// A state shows no fields.
		expect(screen.queryByRole('combobox')).toBeNull()
	})

	it('gives an animated state a Replay that mounts the instance again', () => {
		renderInRouter(<ExampleState of={ThingPlayground} state="animate" />)

		expect(instanceProps()).toEqual({ animate: true })

		expect(screen.getByRole('heading', { name: 'Animated' }).id).toBe('animated')

		const first = screen.getByTestId('instance')

		fireEvent.click(screen.getByRole('button', { name: 'Replay' }))

		expect(screen.getByTestId('instance')).not.toBe(first)
	})

	it('gives a disabled state no Replay', () => {
		renderInRouter(<ExampleState of={ThingPlayground} state="disabled" />)

		expect(screen.queryByRole('button', { name: 'Replay' })).toBeNull()
	})

	it('shows the code of the playground with the prop of the state as an attribute', async () => {
		const { container } = renderInRouter(<ExampleState of={ThingPlayground} state="disabled" />)

		fireEvent.click(screen.getByRole('button', { name: 'Show code' }))

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		await waitFor(() => expect(panel.textContent).toContain('return <Thing disabled />'))
	})

	it('throws for an example that is not a playground', () => {
		function Other() {
			return null
		}

		Object.assign(Other, { ...meta, id: 'other', component: undefined })

		expect(() => renderInRouter(<ExampleState of={Other} state={'disabled' as never} />)).toThrow(
			'ExampleState shows a playground',
		)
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
				<ExamplePlayground of={ThingPlayground} api={api} />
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
