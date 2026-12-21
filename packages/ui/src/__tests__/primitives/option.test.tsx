import type { FC, ReactNode } from 'react'
import { Profiler, createContext, createRef, use } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { OptionSelection } from '../../primitives/option/option'
import { Option, createSelectOption } from '../../primitives/option/option'
import { OptionDescription, OptionText } from '../../primitives/option/option-text'
import { useOptionSelection } from '../../primitives/option/use-option-selection'
import { zu } from '../../recipes/kiso'
import { createKeyedStore } from '../../utilities/keyed-store'
import { bySlot, fireEvent, noop, renderUI, screen } from '../helpers'

describe('Option', () => {
	it('sets aria-selected when selected', () => {
		renderUI(
			<Option selected={true} onSelect={() => {}}>
				Option
			</Option>,
		)

		const option = screen.getByRole('option')

		expect(option).toHaveAttribute('aria-selected', 'true')
	})

	it('sets aria-disabled when disabled', () => {
		renderUI(
			<Option selected={false} disabled onSelect={() => {}}>
				Option
			</Option>,
		)

		const option = screen.getByRole('option')

		expect(option).toHaveAttribute('aria-disabled', 'true')
	})

	it.for([
		{ name: 'calls onSelect on click', press: (option: HTMLElement) => fireEvent.click(option) },
		{
			name: 'selects on Enter key',
			press: (option: HTMLElement) => fireEvent.keyDown(option, { key: 'Enter' }),
		},
		{
			name: 'selects on Space key',
			press: (option: HTMLElement) => fireEvent.keyDown(option, { key: ' ' }),
		},
	])('$name', ({ press }) => {
		const onSelect = vi.fn()

		renderUI(
			<Option selected={false} onSelect={onSelect}>
				Option
			</Option>,
		)

		press(screen.getByRole('option'))

		expect(onSelect).toHaveBeenCalledOnce()
	})

	it.for([
		{
			name: 'does not call onSelect when disabled',
			press: (option: HTMLElement) => fireEvent.click(option),
		},
		{
			name: 'does not select when Enter is pressed and disabled',
			press: (option: HTMLElement) => fireEvent.keyDown(option, { key: 'Enter' }),
		},
	])('$name', ({ press }) => {
		const onSelect = vi.fn()

		renderUI(
			<Option selected={false} disabled onSelect={onSelect}>
				Option
			</Option>,
		)

		press(screen.getByRole('option'))

		expect(onSelect).not.toHaveBeenCalled()
	})

	// Space would scroll the list, and Enter would submit a form around it.
	it('stops the default action of Enter and Space', () => {
		renderUI(
			<Option selected={false} onSelect={() => {}}>
				Option
			</Option>,
		)

		const option = screen.getByRole('option')

		expect(fireEvent.keyDown(option, { key: 'Enter' })).toBe(false)

		expect(fireEvent.keyDown(option, { key: ' ' })).toBe(false)
	})

	// The key that opens a list moves the focus to an option, and its repeats follow.
	it.each(['Enter', ' '])(
		'stops the default action of a repeat of %j, and does not select',
		(key) => {
			const onSelect = vi.fn()

			renderUI(
				<Option selected={false} onSelect={onSelect}>
					Option
				</Option>,
			)

			expect(fireEvent.keyDown(screen.getByRole('option'), { key, repeat: true })).toBe(false)

			expect(onSelect).not.toHaveBeenCalled()
		},
	)

	it.each([
		{ key: 'Enter', ctrlKey: true },
		{ key: 'Enter', metaKey: true },
		{ key: ' ', altKey: true },
	])('leaves the chord $key with a modifier to the browser', (chord) => {
		const onSelect = vi.fn()

		renderUI(
			<Option selected={false} onSelect={onSelect}>
				Option
			</Option>,
		)

		expect(fireEvent.keyDown(screen.getByRole('option'), chord)).toBe(true)

		expect(onSelect).not.toHaveBeenCalled()
	})

	it('commits an unselected option on Tab only with commitOnTab', () => {
		const onSelect = vi.fn()

		const { rerender } = renderUI(
			<Option selected={false} onSelect={onSelect}>
				Option
			</Option>,
		)

		fireEvent.keyDown(screen.getByRole('option'), { key: 'Tab' })

		expect(onSelect).not.toHaveBeenCalled()

		rerender(
			<Option selected={false} commitOnTab onSelect={onSelect}>
				Option
			</Option>,
		)

		fireEvent.keyDown(screen.getByRole('option'), { key: 'Tab' })

		expect(onSelect).toHaveBeenCalledOnce()
	})

	it('ignores keys other than Enter and Space', () => {
		const onSelect = vi.fn()

		renderUI(
			<Option selected={false} onSelect={onSelect}>
				Option
			</Option>,
		)

		fireEvent.keyDown(screen.getByRole('option'), { key: 'a' })

		expect(onSelect).not.toHaveBeenCalled()
	})

	it('runs a consumer onClick first, then selects', () => {
		const calls: string[] = []

		renderUI(
			<Option
				selected={false}
				onSelect={() => calls.push('select')}
				onClick={() => calls.push('consumer')}
			>
				Option
			</Option>,
		)

		fireEvent.click(screen.getByRole('option'))

		expect(calls).toEqual(['consumer', 'select'])
	})

	it('selects after a consumer preventDefault, on click and on Enter', () => {
		const onSelect = vi.fn()

		renderUI(
			<Option
				selected={false}
				onSelect={onSelect}
				onClick={(event) => event.preventDefault()}
				onKeyDown={(event) => event.preventDefault()}
			>
				Option
			</Option>,
		)

		const option = screen.getByRole('option')

		fireEvent.click(option)

		fireEvent.keyDown(option, { key: 'Enter' })

		expect(onSelect).toHaveBeenCalledTimes(2)
	})

	it('runs a consumer onMouseDown and still holds focus in an active-descendant list', () => {
		const onMouseDown = vi.fn()

		renderUI(
			<Option selected={false} onSelect={() => {}} activeDescendant onMouseDown={onMouseDown}>
				Option
			</Option>,
		)

		const held = fireEvent.mouseDown(screen.getByRole('option'))

		expect(onMouseDown).toHaveBeenCalledOnce()

		// `fireEvent` returns false when a handler canceled the event.
		expect(held).toBe(false)
	})

	it('renders the default check icon invisible until the row is selected', () => {
		const { container } = renderUI(
			<Option selected={false} onSelect={() => {}}>
				Option
			</Option>,
		)

		const className = bySlot(container, 'icon')?.getAttribute('class') ?? ''

		expect(className).toContain('invisible')

		expect(className).toContain('group-data-selected/option:visible')
	})

	it('sizes the default check icon with a stepped class, which follows the nearest scope', () => {
		const { container } = renderUI(
			<Option selected={true} onSelect={() => {}}>
				Option
			</Option>,
		)

		expect(bySlot(container, 'icon')).toHaveClass('density-size-[4,4.5,5,5.5,6]')
	})

	it('colors the default check icon with the green marker', () => {
		const { container } = renderUI(
			<Option selected={true} onSelect={() => {}}>
				Option
			</Option>,
		)

		expect(bySlot(container, 'icon')).toHaveClass(...zu.marker.green)
	})
})

const SelectionContext = createContext<OptionSelection>({
	selection: createKeyedStore(() => false),
	multiple: false,
	onSelect: noop,
})

const TestContext: FC<{
	children: ReactNode
	value?: unknown
	multiple?: boolean
	capitalize?: boolean
}> = ({ children, value, multiple = false, capitalize }) => {
	const selection = useOptionSelection(value, multiple)

	return (
		<SelectionContext value={{ selection, multiple, onSelect: noop, capitalize }}>
			{children}
		</SelectionContext>
	)
}

const { Option: SelectOption, Label } = createSelectOption({
	slotPrefix: 'test',
	useSelection: () => use(SelectionContext),
})

describe('createSelectOption', () => {
	it('Option renders with its data-slot', () => {
		const { container } = renderUI(
			<TestContext>
				<SelectOption value="a">Item A</SelectOption>
			</TestContext>,
		)

		const option = bySlot(container, 'test-option')

		expect(option).toBeInTheDocument()
	})

	it('Option passes native attributes, handlers, and a ref to its row', () => {
		const ref = createRef<HTMLDivElement>()

		const onMouseEnter = vi.fn()

		renderUI(
			<TestContext>
				<SelectOption
					value="a"
					ref={ref}
					title="First"
					data-testid="option-a"
					onMouseEnter={onMouseEnter}
				>
					Item A
				</SelectOption>
			</TestContext>,
		)

		const option = screen.getByRole('option')

		expect(ref.current).toBe(option)

		expect(option).toHaveAttribute('title', 'First')

		expect(option).toHaveAttribute('data-testid', 'option-a')

		fireEvent.mouseEnter(option)

		expect(onMouseEnter).toHaveBeenCalledOnce()
	})

	it('Option keeps its role and its selection over consumer attributes', () => {
		renderUI(
			<TestContext value="a">
				{/* @ts-expect-error: the props omit `role`, and a stray value must not land */}
				<SelectOption value="a" role="button">
					Item A
				</SelectOption>
			</TestContext>,
		)

		expect(screen.getByRole('option')).toHaveAttribute('aria-selected', 'true')
	})

	// A multiple selection changes only on Enter, Space, or a click.
	it('Option of a multiple selection does not commit on Tab', () => {
		const onSelect = vi.fn()

		renderUI(
			<SelectionContext
				value={{ selection: createKeyedStore(() => false), multiple: true, onSelect }}
			>
				<SelectOption value="a">Item A</SelectOption>
			</SelectionContext>,
		)

		fireEvent.keyDown(screen.getByRole('option'), { key: 'Tab' })

		expect(onSelect).not.toHaveBeenCalled()
	})

	it('Label capitalizes a string label when the host asks for it', () => {
		renderUI(
			<TestContext capitalize>
				<SelectOption value="a">
					<Label>lower case</Label>
				</SelectOption>
			</TestContext>,
		)

		expect(screen.getByText('Lower case')).toBeInTheDocument()
	})

	it('Label does not re-render when only the selection changes', () => {
		const labelCommits = vi.fn()

		// The option children are created once, so a commit under a Profiler
		// comes from the Label itself and not from its parent.
		const options = ['a', 'b', 'c'].map((value) => (
			<SelectOption key={value} value={value}>
				<Profiler id={value} onRender={labelCommits}>
					<Label>{value}</Label>
				</Profiler>
			</SelectOption>
		))

		const { rerender } = renderUI(
			<TestContext value="a" capitalize>
				{options}
			</TestContext>,
		)

		labelCommits.mockClear()

		rerender(
			<TestContext value="b" capitalize>
				{options}
			</TestContext>,
		)

		expect(labelCommits).not.toHaveBeenCalled()

		expect(screen.getByRole('option', { name: 'B' })).toHaveAttribute('aria-selected', 'true')
	})
	it.each([
		{ multiple: false, before: 'a', after: 'b', changed: ['a', 'b'] },
		{ multiple: true, before: ['a'], after: ['a', 'c'], changed: ['c'] },
	])(
		'a selection change renders only the options whose state changes (multiple: $multiple)',
		({ multiple, before, after, changed }) => {
			const commits = vi.fn()

			// The options are created once, so a commit under a Profiler comes from
			// the option itself and not from its parent.
			const options = ['a', 'b', 'c', 'd'].map((value) => (
				<Profiler key={value} id={value} onRender={commits}>
					<SelectOption value={value}>{value}</SelectOption>
				</Profiler>
			))

			const { rerender } = renderUI(
				<TestContext value={before} multiple={multiple}>
					{options}
				</TestContext>,
			)

			commits.mockClear()

			rerender(
				<TestContext value={after} multiple={multiple}>
					{options}
				</TestContext>,
			)

			expect(commits.mock.calls.map(([id]) => id).sort()).toEqual(changed)

			expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute(
				'aria-selected',
				String(multiple),
			)
		},
	)
})

describe('OptionText and OptionDescription', () => {
	it('OptionDescription renders with its data-slot', () => {
		const { container } = renderUI(
			<TestContext>
				<OptionDescription data-slot="test-description">My Desc</OptionDescription>
			</TestContext>,
		)

		const description = bySlot(container, 'test-description')

		expect(description).toBeInTheDocument()

		expect(screen.getByText('My Desc')).toBeInTheDocument()
	})

	it('OptionText renders with its data-slot and holds the label over the description', () => {
		const { container } = renderUI(
			<TestContext>
				<OptionText data-slot="test-text">
					<Label>My Label</Label>

					<OptionDescription data-slot="test-description">My Desc</OptionDescription>
				</OptionText>
			</TestContext>,
		)

		const text = bySlot(container, 'test-text')

		expect(text).toContainElement(bySlot(container, 'test-label'))

		expect(text).toContainElement(bySlot(container, 'test-description'))

		expect(text).toHaveClass('flex-col')
	})
})
