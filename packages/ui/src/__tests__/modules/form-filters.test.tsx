import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import { Checkbox } from '../../components/checkbox'
import { Field } from '../../components/fieldset'
import { Input } from '../../components/input'
import { Radio } from '../../components/radio'
import { SearchInput } from '../../components/search-input'
import { RangeSlider } from '../../components/slider'
import { Switch } from '../../components/switch'
import { Textarea } from '../../components/textarea'
import {
	Form,
	FormFilters,
	FormFiltersBar,
	FormFiltersClear,
	FormFiltersRow,
	useFormFilters,
} from '../../modules/form'
import { useFormFiltersRegions } from '../../modules/form/form-filters/context'
import { useFormActions, useFormResets } from '../../primitives/form/context'
import { useFormValue } from '../../primitives/form/use-form-value'
import {
	allBySlot,
	bySlot,
	expectAnnouncement,
	fireEvent,
	flushAnnouncer,
	getSlot,
	liveRegion,
	renderUI,
	screen,
	setupUser,
} from '../helpers'

/** A value-shaped control that binds a field by `name`, as the library controls do. */
function Toggle({
	name,
	onValueChange,
}: {
	name?: string
	onValueChange?: (value: boolean | null) => void
}) {
	const { setValue } = useFormValue<boolean>(name, { onValueChange })

	return (
		<button type="button" onClick={() => setValue(true)}>
			Toggle
		</button>
	)
}

/**
 * Renders a controlled bar that holds one field. Gives the render result, the
 * `onValueChange` spy of the bar, and `rerenderValue`, which renders the same
 * bar with another value.
 */
function renderField(control: ReactNode, value: Record<string, unknown> = {}) {
	const onValueChange = vi.fn()

	const bar = (next: Record<string, unknown>) => (
		<FormFilters aria-label="Filters" value={next} onValueChange={onValueChange}>
			<Field>{control}</Field>
		</FormFilters>
	)

	const view = renderUI(bar(value))

	return {
		...view,
		onValueChange,
		rerenderValue: (next: Record<string, unknown>) => view.rerender(bar(next)),
	}
}

/** Shows the `activeCount` of the enclosing bar. */
function ActiveCount(): ReactNode {
	const { activeCount } = useFormFilters()

	return <span data-slot="count">{activeCount}</span>
}

describe('FormFilters group', () => {
	it('exposes the bar as a named role="group"', () => {
		renderUI(
			<FormFilters aria-label="Order filters">
				<Field>
					<Input name="name" />
				</Field>
			</FormFilters>,
		)

		expect(screen.getByRole('group', { name: 'Order filters' })).toBeInTheDocument()
	})

	it('disables the Control cascade, also for a control that is not form-associated', () => {
		const { container } = renderUI(
			<FormFilters aria-label="Order filters" disabled>
				<Field>
					<RangeSlider name="price" />
				</Field>
			</FormFilters>,
		)

		expect(getSlot(container, 'slider-range')).toHaveAttribute('data-disabled')
	})
})

describe('FormFilters fields', () => {
	it('binds the slot to the control by name', () => {
		const { container } = renderField(<Input name="name" />, { name: 'hello' })

		const input = getSlot<HTMLInputElement>(container, 'input')

		expect(input.value).toBe('hello')
	})

	it('drives a Checkbox via checked, reflecting the boolean slot', async () => {
		const { container, onValueChange, rerenderValue } = renderField(<Checkbox name="done" />, {
			done: true,
		})

		const checkbox = getSlot<HTMLInputElement>(container, 'checkbox')

		// A toggle reads `checked`, not `value`; without it the control never
		// reflects the filter state.
		expect(checkbox.checked).toBe(true)

		rerenderValue({})

		expect(checkbox.checked).toBe(false)

		const user = setupUser()

		await user.click(checkbox)

		expect(onValueChange).toHaveBeenCalledWith({ done: true })
	})

	it('binds a Radio group through the name of a custom control', async () => {
		const onValueChange = vi.fn()

		function Rating({ name }: { name?: string }) {
			const { value, setValue } = useFormValue<number>(name)

			return [3, 4].map((option) => (
				<Radio
					key={option}
					name="rating-group"
					value={option}
					checked={value === option}
					onChange={() => setValue(option)}
				/>
			))
		}

		const { container, rerender } = renderUI(
			<FormFilters aria-label="Filters" value={{ rating: 3 }} onValueChange={onValueChange}>
				<Field>
					<Rating name="rating" />
				</Field>
			</FormFilters>,
		)

		const radios = allBySlot(container, 'radio') as HTMLInputElement[]

		expect(radios[0]?.checked).toBe(true)

		await setupUser().click(radios[1] as HTMLInputElement)

		// The slot holds the option value, not the string of the DOM.
		expect(onValueChange).toHaveBeenCalledWith({ rating: 4 })

		rerender(
			<FormFilters aria-label="Filters" value={{}} onValueChange={onValueChange}>
				<Field>
					<Rating name="rating" />
				</Field>
			</FormFilters>,
		)

		expect(radios.every((radio) => !radio.checked)).toBe(true)
	})

	it('runs the own handlers of the child beside the binding', async () => {
		const onChange = vi.fn()

		const onClear = vi.fn()

		const { container, onValueChange } = renderField(
			<SearchInput name="q" onChange={onChange} onClear={onClear} />,
			{ q: 'a' },
		)

		const user = setupUser()

		await user.clear(getSlot<HTMLInputElement>(container, 'search-input'))

		expect(onChange).toHaveBeenCalled()

		expect(onClear).toHaveBeenCalled()

		expect(onValueChange).toHaveBeenCalledWith({})
	})

	it('binds a control built on the Form field hooks', async () => {
		const own = vi.fn()

		const { onValueChange } = renderField(<Toggle name="done" onValueChange={own} />)

		await setupUser().click(screen.getByRole('button', { name: 'Toggle' }))

		expect(own).toHaveBeenCalledWith(true)

		expect(onValueChange).toHaveBeenCalledWith({ done: true })
	})

	it('drives a Switch via checked, reflecting the boolean slot', async () => {
		const { container, onValueChange } = renderField(<Switch name="on" />)

		const toggle = getSlot<HTMLInputElement>(container, 'switch')

		expect(toggle.checked).toBe(false)

		await setupUser().click(toggle)

		expect(onValueChange).toHaveBeenCalledWith({ on: true })
	})

	it('binds a Textarea through onChange', async () => {
		const { container, onValueChange } = renderField(<Textarea name="note" />, { note: 'a' })

		const textarea = getSlot<HTMLTextAreaElement>(container, 'textarea')

		expect(textarea.value).toBe('a')

		await setupUser().type(textarea, 'b')

		expect(onValueChange).toHaveBeenCalledWith({ note: 'ab' })
	})

	it('clears the slot from the SearchInput clear button', async () => {
		const { onValueChange } = renderField(<SearchInput name="q" />, { q: 'a' })

		await setupUser().click(screen.getByRole('button', { name: 'Clear search' }))

		expect(onValueChange).toHaveBeenCalledWith({})
	})

	it('binds a custom control through its name', async () => {
		function RawInput({ name }: { name?: string }) {
			const { value, setValue } = useFormValue<string>(name)

			return (
				<input
					data-slot="raw-input"
					value={value ?? ''}
					onChange={(event) => setValue(event.target.value)}
				/>
			)
		}

		const { container, onValueChange } = renderField(<RawInput name="name" />, { name: '' })

		const input = getSlot<HTMLInputElement>(container, 'raw-input')

		const user = setupUser()

		await user.type(input, 'b')

		expect(onValueChange).toHaveBeenCalledWith(expect.objectContaining({ name: 'b' }))
	})

	it('lets the own value of a control win over the slot', () => {
		const { container } = renderField(<Input name="name" value="own" onChange={() => {}} />, {
			name: 'slot',
		})

		expect(getSlot<HTMLInputElement>(container, 'input').value).toBe('own')
	})

	it('keeps the fields of a bar inside a Form out of the Form', async () => {
		const onSubmit = vi.fn()

		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ q: 'form' }} onSubmit={onSubmit}>
				<Input name="q" />
				<FormFilters aria-label="Filters" value={{}} onValueChange={onValueChange}>
					<Field>
						<Input name="q" />
					</Field>
				</FormFilters>
			</Form>,
		)

		const inputs = allBySlot(container, 'input') as HTMLInputElement[]

		await setupUser().type(inputs[1] as HTMLInputElement, 'b')

		expect(onValueChange).toHaveBeenCalledWith({ q: 'b' })

		expect(inputs[0]?.value).toBe('form')
	})
})

describe('FormFilters announcements', () => {
	it('announces the active count politely when filters change, skipping mount', async () => {
		const { rerender } = renderUI(
			<FormFilters aria-label="Filters" value={{ name: 'a' }} onValueChange={() => {}}>
				<Field>
					<Input name="name" />
				</Field>
			</FormFilters>,
		)

		// Wait past the announcer's first write, so that an announcement on mount shows
		// here.
		await flushAnnouncer()

		// Lazily created on first announce; absent means nothing was announced on mount.
		expect(liveRegion()?.textContent ?? '').toBe('')

		rerender(
			<FormFilters aria-label="Filters" value={{ name: 'a', other: 'b' }} onValueChange={() => {}}>
				<Field>
					<Input name="name" />
				</Field>
			</FormFilters>,
		)

		await expectAnnouncement('2 filters active')
	})
})

describe('FormFiltersClear', () => {
	it('clears all filter values when clicked', async () => {
		const onChange = vi.fn()

		renderUI(
			<FormFilters
				aria-label="Filters"
				value={{ name: 'hello', status: 'active' }}
				onValueChange={onChange}
			>
				<Field>
					<Input name="name" />
				</Field>
				<FormFiltersClear>
					<Button>Clear</Button>
				</FormFiltersClear>
			</FormFilters>,
		)

		const user = setupUser()

		await user.click(screen.getByText('Clear'))

		expect(onChange).toHaveBeenCalledWith({})
	})

	it('leaves the fallback trigger on the Button default, and takes an override', () => {
		function bar(props: { variant?: 'soft'; color?: 'red' }) {
			return (
				<FormFilters aria-label="Filters" value={{ name: 'hello' }}>
					<Field>
						<Input name="name" />
					</Field>
					<FormFiltersClear {...props}>Clear</FormFiltersClear>
				</FormFilters>
			)
		}

		// Clearing a filter undoes a view and not a record, so the shared default
		// stays whatever Button's is: an app that wants weight asks for it.
		const plain = bySlot(renderUI(bar({})).container, 'form-filters-clear')?.className ?? ''

		expect(plain).not.toContain('bg-red')

		const loud =
			bySlot(renderUI(bar({ variant: 'soft', color: 'red' })).container, 'form-filters-clear')
				?.className ?? ''

		expect(loud).not.toBe(plain)

		expect(loud).toContain('red')
	})

	it('leaves an element child’s own treatment alone', () => {
		// The clone path lends the child the clear action and nothing else, so the
		// fallback's knobs must not reach it.
		const { container } = renderUI(
			<FormFilters aria-label="Filters" value={{ name: 'hello' }}>
				<Field>
					<Input name="name" />
				</Field>
				<FormFiltersClear variant="soft" color="red">
					<Button>Clear</Button>
				</FormFiltersClear>
			</FormFilters>,
		)

		expect(bySlot(container, 'form-filters-clear')).toBeNull()

		expect(screen.getByText('Clear').className).not.toContain('red')
	})

	it('resets to defaultValue when provided', async () => {
		const onChange = vi.fn()

		const defaults = { name: '', status: 'all' }

		renderUI(
			<FormFilters
				aria-label="Filters"
				value={{ name: 'hello', status: 'active' }}
				defaultValue={defaults}
				onValueChange={onChange}
			>
				<Field>
					<Input name="name" />
				</Field>
				<FormFiltersClear>
					<Button>Clear</Button>
				</FormFiltersClear>
			</FormFilters>,
		)

		const user = setupUser()

		await user.click(screen.getByText('Clear'))

		expect(onChange).toHaveBeenCalledWith(defaults)
	})

	it('preserves the child element onClick alongside the clear behavior', async () => {
		const onChange = vi.fn()

		const childClick = vi.fn()

		renderUI(
			<FormFilters aria-label="Filters" value={{ name: 'hello' }} onValueChange={onChange}>
				<FormFiltersClear>
					<Button onClick={childClick}>Clear</Button>
				</FormFiltersClear>
			</FormFilters>,
		)

		const user = setupUser()

		await user.click(screen.getByText('Clear'))

		expect(childClick).toHaveBeenCalled()

		expect(onChange).toHaveBeenLastCalledWith({})
	})

	it('merges the FormFiltersClear className into the child element', () => {
		renderUI(
			<FormFilters aria-label="Filters" value={{ name: 'hello' }}>
				<FormFiltersClear className="from-wrapper">
					<Button>Clear</Button>
				</FormFiltersClear>
			</FormFilters>,
		)

		const button = screen.getByText('Clear').closest('button')

		expect(button?.className).toContain('from-wrapper')
	})

	it.each(['rail', 'stack'] as const)(
		'renders only while there is something to clear in a %s',
		async (layout) => {
			renderUI(
				<FormFilters aria-label="Filters" layout={layout}>
					<FormFiltersBar>
						<FormFiltersRow>
							<Field>
								<Input name="name" aria-label="Name" />
							</Field>
						</FormFiltersRow>
						<FormFiltersClear>Clear</FormFiltersClear>
					</FormFiltersBar>
				</FormFilters>,
			)

			expect(screen.queryByText('Clear')).not.toBeInTheDocument()

			await setupUser().type(screen.getByRole('textbox', { name: 'Name' }), 'a')

			expect(screen.getByRole('button', { name: 'Clear' })).toBeVisible()
		},
	)

	it('renders nothing while the bar holds its default', () => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters" defaultValue={{ status: 'all' }}>
				<FormFiltersClear>Clear</FormFiltersClear>
			</FormFilters>,
		)

		expect(bySlot(container, 'form-filters-clear')).toBeNull()
	})

	it('moves the focus when the caller commits the clear at once', async () => {
		renderUI(
			<FormFilters aria-label="Filters" onClear={() => flushSync(() => {})}>
				<Field>
					<Input name="name" aria-label="Name" />
				</Field>
				<FormFiltersClear>Clear</FormFiltersClear>
			</FormFilters>,
		)

		const user = setupUser()

		const input = screen.getByRole('textbox', { name: 'Name' })

		await user.type(input, 'a')

		await user.tab()

		await user.keyboard('{Enter}')

		expect(screen.queryByText('Clear')).not.toBeInTheDocument()

		expect(input).toHaveFocus()
	})

	it('moves the focus to the first control after a clear from the keyboard', async () => {
		renderUI(
			<FormFilters aria-label="Filters" defaultValue={{ name: 'hello' }} value={{ name: 'hi' }}>
				<Field>
					<Input name="name" aria-label="Name" />
				</Field>
				<FormFiltersClear>Clear</FormFiltersClear>
			</FormFilters>,
		)

		const clear = screen.getByRole('button', { name: 'Clear' })

		clear.focus()

		await setupUser().keyboard('{Enter}')

		expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
	})

	it('moves the focus to the bar after a pointer clear, and opens no keyboard', async () => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters" value={{ name: 'hi' }}>
				<Field>
					<Input name="name" aria-label="Name" />
				</Field>
				<FormFiltersClear>Clear</FormFiltersClear>
			</FormFilters>,
		)

		// A pointer press focuses the button, as in desktop Chrome and Firefox.
		await setupUser().click(screen.getByRole('button', { name: 'Clear' }))

		const bar = getSlot(container, 'form-filters')

		expect(bar).toHaveFocus()

		expect(screen.getByRole('textbox', { name: 'Name' })).not.toHaveFocus()
	})

	it('keeps the bar out of the tab order', () => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters">
				<FormFiltersClear>Clear</FormFiltersClear>
			</FormFilters>,
		)

		expect(getSlot(container, 'form-filters')).toHaveAttribute('tabindex', '-1')
	})

	it('leaves the focus alone after a pointer clear from outside the trigger', async () => {
		renderUI(
			<>
				<input aria-label="Search" />
				<FormFilters aria-label="Filters" value={{ name: 'hi' }}>
					<Field>
						<Input name="name" aria-label="Name" />
					</Field>
					<FormFiltersClear>Clear</FormFiltersClear>
				</FormFilters>
			</>,
		)

		const search = screen.getByRole('textbox', { name: 'Search' })

		search.focus()

		// A click that does not move the focus, as a press with `preventDefault`
		// on `mousedown` does.
		fireEvent.click(screen.getByRole('button', { name: 'Clear' }), { detail: 1 })

		expect(search).toHaveFocus()
	})

	it('renders the default Button for a bare string child', async () => {
		const onChange = vi.fn()

		renderUI(
			<FormFilters aria-label="Filters" value={{ name: 'hello' }} onValueChange={onChange}>
				<FormFiltersClear>Clear all</FormFiltersClear>
			</FormFilters>,
		)

		const user = setupUser()

		// The documented non-element fallback: a bare string renders a default
		// Button instead of throwing through `Children.only`.
		await user.click(screen.getByRole('button', { name: 'Clear all' }))

		expect(onChange).toHaveBeenLastCalledWith({})
	})
})

describe('useFormFilters', () => {
	it('reports activeCount as the number of non-empty values', () => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters" value={{ a: 'yes', b: '', c: undefined, d: [], e: [1] }}>
				<ActiveCount />
			</FormFilters>,
		)

		// 'yes' and [1] are active, '' and undefined and [] are not
		expect(bySlot(container, 'count')?.textContent).toBe('2')
	})
})

describe('Filter (uncontrolled)', () => {
	it('renders only the changed field when a value changes', async () => {
		const renders = vi.fn()

		function Still(_: { name?: string }) {
			renders()

			return null
		}

		renderUI(
			<FormFilters aria-label="Filters">
				<FormFiltersBar>
					<FormFiltersRow>
						<Field>
							<Input name="search" aria-label="Search" />
						</Field>
						<Field>
							<Still name="still" />
						</Field>
					</FormFiltersRow>
				</FormFiltersBar>
			</FormFilters>,
		)

		renders.mockClear()

		const search = screen.getByRole('textbox', { name: 'Search' })

		await setupUser().type(search, 'abc')

		expect(search).toHaveValue('abc')

		expect(renders).not.toHaveBeenCalled()
	})

	it('manages state internally with defaultValue', async () => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters" defaultValue={{ name: '' }}>
				<Field>
					<Input name="name" />
				</Field>
				<ActiveCount />
			</FormFilters>,
		)

		const input = getSlot<HTMLInputElement>(container, 'input')

		const user = setupUser()

		await user.type(input, 'test')

		expect(bySlot(container, 'count')?.textContent).toBe('1')
	})
})

describe('FormFilters extras', () => {
	it('invokes onClear in addition to clearing values', async () => {
		const onClear = vi.fn()

		renderUI(
			<FormFilters aria-label="Filters" value={{ name: 'hello' }} onClear={onClear}>
				<FormFiltersClear>
					<Button>Clear</Button>
				</FormFiltersClear>
			</FormFilters>,
		)

		const user = setupUser()

		await user.click(screen.getByText('Clear'))

		expect(onClear).toHaveBeenCalled()
	})

	it('counts a reset from the form actions as a reset, as a clear is', async () => {
		function Probe() {
			const { reset } = useFormActions() ?? {}

			return (
				<>
					<output data-testid="resets">{useFormResets()}</output>
					<Button onClick={() => reset?.()}>Reset</Button>
				</>
			)
		}

		renderUI(
			<FormFilters aria-label="Filters" defaultValue={{ name: 'hello' }}>
				<Probe />
			</FormFilters>,
		)

		await setupUser().click(screen.getByText('Reset'))

		expect(screen.getByTestId('resets')).toHaveTextContent('1')
	})

	it('stretches its fields to equal width from the row', () => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters">
				<FormFiltersBar>
					<FormFiltersRow equal>
						<Field>
							<Input name="a" />
						</Field>
						<Field>
							<Input name="b" />
						</Field>
					</FormFiltersRow>
				</FormFiltersBar>
			</FormFilters>,
		)

		expect(bySlot(container, 'form-filters-row')?.className).toContain('*:flex-1')
	})

	it('removes a key from the value when the field is set to an empty/inactive value', async () => {
		const onChange = vi.fn()

		const { container } = renderUI(
			<FormFilters aria-label="Filters" defaultValue={{ name: 'hello' }} onValueChange={onChange}>
				<Field>
					<Input name="name" />
				</Field>
			</FormFilters>,
		)

		const input = getSlot<HTMLInputElement>(container, 'input')

		const user = setupUser()

		await user.clear(input)

		// Empty string is inactive: FormFilters drops `name` from the value object.
		expect(onChange).toHaveBeenCalled()

		expect(onChange.mock.lastCall?.[0]).not.toHaveProperty('name')
	})
})

describe('FormFilters context', () => {
	it('keeps its context value while it holds no value', () => {
		const renders = vi.fn()

		function Probe() {
			useFormFilters()

			renders()

			return null
		}

		// Created once, so a second render of the probe comes from a context change.
		const children = <Probe />

		const { rerender } = renderUI(<FormFilters aria-label="Orders">{children}</FormFilters>)

		rerender(<FormFilters aria-label="Open orders">{children}</FormFilters>)

		expect(renders).toHaveBeenCalledOnce()
	})

	it('gives a new layout and a new name to the regions', () => {
		function Probe() {
			const { rail, name } = useFormFiltersRegions()

			return <output>{`${rail ? 'rail' : 'stack'}, ${name.label}`}</output>
		}

		// Created once, so the probe follows the context and not its parent.
		const children = <Probe />

		const { rerender } = renderUI(<FormFilters aria-label="Orders">{children}</FormFilters>)

		rerender(
			<FormFilters aria-label="Orders" layout="rail">
				{children}
			</FormFilters>,
		)

		expect(screen.getByRole('status')).toHaveTextContent('rail, Orders')

		rerender(
			<FormFilters aria-label="Open orders" layout="rail">
				{children}
			</FormFilters>,
		)

		expect(screen.getByRole('status')).toHaveTextContent('rail, Open orders')
	})
})

describe('FormFilters native props', () => {
	it('passes the native props of each part to its element', () => {
		const { container } = renderUI(
			// A Clear shows only while a field holds a value that the default does not.
			<FormFilters aria-label="Filters" value={{ q: 'a' }}>
				<FormFiltersBar id="bar" data-probe="bar">
					<FormFiltersRow id="row" aria-describedby="hint">
						<Field id="field" data-probe="field">
							<Input name="q" aria-label="Query" />
						</Field>
					</FormFiltersRow>
					<FormFiltersClear aria-describedby="hint">Clear</FormFiltersClear>
				</FormFiltersBar>
			</FormFilters>,
		)

		expect(getSlot(container, 'form-filters-bar')).toHaveAttribute('id', 'bar')

		expect(getSlot(container, 'form-filters-bar')).toHaveAttribute('data-probe', 'bar')

		expect(getSlot(container, 'form-filters-row')).toHaveAttribute('aria-describedby', 'hint')

		expect(document.getElementById('field')).toHaveAttribute('data-probe', 'field')

		expect(screen.getByRole('button', { name: 'Clear' })).toHaveAttribute(
			'aria-describedby',
			'hint',
		)
	})

	it.each(['rail', 'stack'] as const)('gives the consumer ref the row under a %s', (layout) => {
		let row: HTMLDivElement | null = null

		const { container } = renderUI(
			<FormFilters aria-label="Filters" layout={layout}>
				<FormFiltersBar>
					<FormFiltersRow
						ref={(node) => {
							row = node
						}}
					>
						<Field>
							<Input name="q" aria-label="Query" />
						</Field>
					</FormFiltersRow>
				</FormFiltersBar>
			</FormFilters>,
		)

		expect(row).toBe(getSlot(container, 'form-filters-row'))
	})

	it.each(['rail', 'stack'] as const)('puts the row className on the row under a %s', (layout) => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters" layout={layout}>
				<FormFiltersBar>
					<FormFiltersRow className="px-6">
						<Field>
							<Input name="q" aria-label="Query" />
						</Field>
					</FormFiltersRow>
				</FormFiltersBar>
			</FormFilters>,
		)

		expect(getSlot(container, 'form-filters-row')).toHaveClass('px-6')
	})

	it('runs the consumer onClick of the fallback trigger before the clear', async () => {
		const onValueChange = vi.fn()

		const onClick = vi.fn(() => expect(onValueChange).not.toHaveBeenCalled())

		renderUI(
			<FormFilters aria-label="Filters" value={{ q: 'a' }} onValueChange={onValueChange}>
				<FormFiltersClear onClick={onClick}>Clear</FormFiltersClear>
			</FormFilters>,
		)

		await setupUser().click(screen.getByRole('button', { name: 'Clear' }))

		expect(onClick).toHaveBeenCalledOnce()

		expect(onValueChange).toHaveBeenLastCalledWith({})
	})

	it('clears on a consumer onClick that calls preventDefault, as the cloned child does', async () => {
		const onValueChange = vi.fn()

		renderUI(
			<FormFilters aria-label="Filters" value={{ q: 'a' }} onValueChange={onValueChange}>
				<FormFiltersClear onClick={(event) => event.preventDefault()}>Clear</FormFiltersClear>
			</FormFilters>,
		)

		await setupUser().click(screen.getByRole('button', { name: 'Clear' }))

		expect(onValueChange).toHaveBeenLastCalledWith({})
	})
})
