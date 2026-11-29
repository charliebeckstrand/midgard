// @vitest-environment node
import { parseAst } from 'vite'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { ARGUMENT_LENGTH, bindComponentEvents } from '../debug/component-events.ts'
import { setDebugging } from '../debug/debug.ts'
import { clearActions, getActions } from '../kit/example/example-action-log.ts'
import { labelPage, labelProps } from '../plugin/component-events.ts'

const label = (code: string) => labelProps(parseAst(code, { lang: 'tsx' }), code)

/** The file of the test page. */
const FILE = 'components/tabs/basic.tsx'

const componentEvent = bindComponentEvents(FILE)

/** A callback that takes any arguments. */
const spy = () => vi.fn<(...args: unknown[]) => unknown>()

/** Empties the Actions of the test page, and gives a function that reads their lines, oldest first. */
function collect(): () => string[] {
	setDebugging(true)

	onTestFinished(() => setDebugging(false))

	clearActions(FILE)

	onTestFinished(() => clearActions(FILE))

	return () =>
		getActions(FILE)
			.map(({ name, text }) => `${name} ${text}`)
			.toReversed()
}

describe('labelProps', () => {
	it('wraps each callback prop of a component with the tag and the prop as the label', () => {
		expect(label('const a = <Tabs value="Payment" onValueChange={(value) => set(value)} />')).toBe(
			'const a = <Tabs value="Payment" onValueChange={__componentEvent("Tabs", "onValueChange", (value) => set(value))} />',
		)

		expect(label('const a = <Chat.Prompt onSubmit={send} />')).toBe(
			'const a = <Chat.Prompt onSubmit={__componentEvent("Chat.Prompt", "onSubmit", send)} />',
		)
	})

	it('wraps a component inside the callback of another component', () => {
		expect(label('<A onRender={() => <B onPick={pick} />} />')).toBe(
			'<A onRender={__componentEvent("A", "onRender", () => <B onPick={__componentEvent("B", "onPick", pick)} />)} />',
		)
	})

	it('wraps each value of a component that can hold a callback, and each spread', () => {
		expect(label('<Grid rows={rows} sort={{ value, onValueChange: set }} {...tree} />')).toBe(
			'<Grid rows={__componentEvent("Grid", "rows", rows)} sort={__componentEvent("Grid", "sort", { value, onValueChange: set })} {...__componentEvent("Grid", "", tree)} />',
		)
	})

	it('leaves host elements, and the values that cannot hold a callback', () => {
		expect(
			label(
				'<div onClick={f}><Tabs key={k} ref={r} size="sm" count={2} label={`a`} icon={<I />} render={(row) => row} /></div>',
			),
		).toBeUndefined()
	})
})

describe('componentEvent', () => {
	it('gives each value with no change while the debug tools do not run', () => {
		const items = collect()

		setDebugging(false)

		const callback = spy()

		expect(componentEvent('Tabs', 'onValueChange', callback)).toBe(callback)

		callback('Payment')

		expect(items()).toEqual([])
	})

	it('adds each call to the Actions of its file, newest first', () => {
		collect()

		const callback = spy()

		const wrapped = componentEvent('Tabs', 'onValueChange', callback)

		wrapped('Payment')

		wrapped('Shipping')

		expect(callback).toHaveBeenCalledTimes(2)

		expect(getActions(FILE).map(({ name, text }) => `${name} ${text}`)).toEqual([
			'Tabs onValueChange("Shipping")',
			'Tabs onValueChange("Payment")',
		])

		expect(getActions('other.tsx')).toEqual([])
	})

	it('writes each call with its arguments, and calls the callback', () => {
		const texts = collect()

		const callback = spy().mockReturnValue('kept')

		const wrapped = componentEvent('Tabs', 'onValueChange', callback)

		expect(wrapped('Payment', { index: 1 })).toBe('kept')

		expect(callback).toHaveBeenCalledWith('Payment', { index: 1 })

		expect(texts()).toEqual(['Tabs onValueChange("Payment", {"index":1})'])
	})

	it('writes an event as its type', () => {
		const texts = collect()

		componentEvent('Button', 'onClick', spy())(new Event('click'))

		componentEvent('Button', 'onClick', spy())({ nativeEvent: new Event('click'), type: 'click' })

		expect(texts()).toEqual(['Button onClick("<click>")', 'Button onClick("<click>")'])
	})

	it('writes the event of a form control with the state of the control', () => {
		const texts = collect()

		const input = { tagName: 'INPUT', type: 'email', value: 'wade@example.com' }

		const checkbox = { tagName: 'INPUT', type: 'checkbox', checked: false, value: 'on' }

		const textarea = { tagName: 'TEXTAREA', value: 'Notes' }

		const onChange = componentEvent('Input', 'onChange', spy())

		for (const target of [input, checkbox, textarea, { tagName: 'BUTTON', value: 'Save' }]) {
			onChange({ nativeEvent: new Event('change'), type: 'change', target })
		}

		expect(texts()).toEqual([
			'Input onChange("<change: wade@example.com>")',
			'Input onChange("<change: false>")',
			'Input onChange("<change: Notes>")',
			'Input onChange("<change>")',
		])
	})

	it('writes a date as its local date and time, and a file as its name', () => {
		const texts = collect()

		componentEvent('DatePicker', 'onValueChange', spy())(new Date(2026, 5, 15))

		componentEvent('FileUpload', 'onValueChange', spy())([new File([''], 'report.pdf')])

		expect(texts()).toEqual([
			'DatePicker onValueChange("2026-06-15T00:00:00")',
			'FileUpload onValueChange(["<File report.pdf>"])',
		])
	})

	it('writes the calls of a Controlled example while the debug tools do not run', () => {
		const file = 'components/tabs/controlled.tsx'

		clearActions(file)

		onTestFinished(() => clearActions(file))

		const callback = spy()

		const wrapped = bindComponentEvents(file)('Tabs', 'onValueChange', callback)

		expect(wrapped).not.toBe(callback)

		wrapped('Payment')

		expect(getActions(file).map(({ text }) => text)).toEqual(['onValueChange("Payment")'])
	})

	it('writes a set as an array and a map as its entries', () => {
		const texts = collect()

		componentEvent('Grid', 'onValueChange', spy())(new Set([1, 2]), new Map([['a', 1]]))

		expect(texts()).toEqual(['Grid onValueChange([1,2], [["a",1]])'])
	})

	it('cuts a long argument', () => {
		const texts = collect()

		componentEvent('Input', 'onChange', spy())('x'.repeat(ARGUMENT_LENGTH * 2), 'short')

		expect(texts()).toEqual([
			`Input onChange(${JSON.stringify('x'.repeat(ARGUMENT_LENGTH * 2)).slice(0, ARGUMENT_LENGTH)}…, "short")`,
		])
	})

	it('gives the full arguments as the detail, and no detail for a call with none', () => {
		collect()

		const long = 'x'.repeat(ARGUMENT_LENGTH * 2)

		componentEvent('Input', 'onChange', spy())(long, new Event('input'), undefined)

		componentEvent('Dialog', 'onClose', spy())()

		expect(
			getActions(FILE)
				.map(({ detail }) => detail)
				.toReversed(),
		).toEqual([[long, '<input>', 'undefined'], undefined])
	})

	it('keeps the identity of the wrapper while the callback keeps its own', () => {
		collect()

		const callback = spy()

		expect(componentEvent('Tab', 'onPreload', callback)).toBe(
			componentEvent('Tab', 'onPreload', callback),
		)
	})

	it('wraps each callback in a plain object or an array, with its path', () => {
		const texts = collect()

		const set = spy()

		const sort = componentEvent('Grid', 'sort', { value: 'name', onValueChange: set })

		sort.onValueChange('age')

		expect(sort.value).toBe('name')

		expect(set).toHaveBeenCalledWith('age')

		const items = componentEvent('Menu', 'items', [{ key: 'a' }, { key: 'b', onAction: spy() }])

		items[1]?.onAction?.()

		const tree = componentEvent('JsonTree', '', { data: {}, onExpandedChange: spy() })

		tree.onExpandedChange(new Set(['$']))

		expect(texts()).toEqual([
			'Grid sort.onValueChange("age")',
			'Menu items[1].onAction()',
			'JsonTree onExpandedChange(["$"])',
		])
	})

	it('keeps a value that holds no callback, and the identity of a copy while the value keeps its own', () => {
		collect()

		const rows = [{ name: 'Ada' }]

		const render = () => null

		const element = { $$typeof: Symbol.for('react.element'), props: { onClick: spy() } }

		expect(componentEvent('Grid', 'rows', rows)).toBe(rows)

		expect(componentEvent('List', 'render', render)).toBe(render)

		expect(componentEvent('Card', 'icon', element)).toBe(element)

		const sort = { onValueChange: spy() }

		expect(componentEvent('Grid', 'sort', sort)).toBe(componentEvent('Grid', 'sort', sort))
	})

	it('stops at a value that holds itself', () => {
		const texts = collect()

		const loop: { self?: unknown; onPick: () => void } = { onPick: spy() }

		loop.self = loop

		componentEvent('Tree', 'node', loop).onPick()

		expect(texts()).toEqual(['Tree node.onPick()'])
	})
})

describe('labelPage', () => {
	it('binds the events to the file of the page on the first line', () => {
		const code = [
			"import { Grid } from 'ui/modules/grid'",
			'export const a = <Grid onSort={useSort()} />',
		].join('\n')

		const labeled = labelPage(parseAst(code, { lang: 'tsx' }), code, FILE)

		expect(labeled?.split('\n')[0]).toMatch(
			/^import \{ bindComponentEvents as __bindComponentEvents \} from .*;const __componentEvent = __bindComponentEvents\("components\/tabs\/basic\.tsx"\);/,
		)

		expect(labeled).toContain('onSort={__componentEvent("Grid", "onSort", useSort())}')
	})

	it('gives nothing for a page with no value to wrap', () => {
		const code = "import { Grid } from 'ui/modules/grid'\nexport const a = <Grid />"

		expect(labelPage(parseAst(code, { lang: 'tsx' }), code, FILE)).toBeUndefined()
	})
})
