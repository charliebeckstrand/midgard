import type { ComponentProps, ReactNode } from 'react'
import { createRef, use, useEffect, useMemo, useRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
	Combobox,
	ComboboxCreateOption,
	ComboboxDescription,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	ComboboxText,
} from '../../components/combobox'
import { ComboboxPanel } from '../../components/combobox/combobox-panel'
import { followOptions, highlightSelection } from '../../components/combobox/use-combobox-highlight'
import { useComboboxQuery } from '../../components/combobox/use-combobox-query'
import { Control } from '../../components/control'
import { Description, Field, Fieldset, Label, Message } from '../../components/fieldset'
import type { HighlightOrigin, VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import { Form } from '../../modules/form'
import { VirtualItemSourceContext } from '../../primitives/virtual/context'
import { LocaleProvider } from '../../providers/locale'
import { NO_HOVER_QUERY } from '../../utilities/media-query'
import {
	act,
	attach,
	bySlot,
	expectAnnouncement,
	fireEvent,
	flushAnnouncer,
	getSlot,
	liveRegion,
	mockDomGeometry,
	present,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	waitFor,
	within,
} from '../helpers'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'
import { serverMarkup } from '../helpers/hydrate'

/** The icon of the default chevron in the suffix. */
const chevron = (container: HTMLElement) => getSlot(getSlot(container, 'suffix'), 'icon')

describe('Combobox', () => {
	it('renders input with combobox role', () => {
		const { container } = renderUI(
			<Combobox>
				<div>Option</div>
			</Combobox>,
		)

		const input = bySlot(container, 'combobox-input')

		expect(input).toBeInTheDocument()

		expect(input).toHaveRole('combobox')
	})

	it('renders placeholder text', () => {
		const { container } = renderUI(
			<Combobox placeholder="Type here">
				<div>Option</div>
			</Combobox>,
		)

		const input = bySlot(container, 'combobox-input')

		expect(input).toHaveAttribute('placeholder', 'Type here')
	})

	it('names the input via aria-label', () => {
		const { container } = renderUI(
			<Combobox aria-label="City">
				<div>Option</div>
			</Combobox>,
		)

		expect(bySlot(container, 'combobox-input')).toHaveAttribute('aria-label', 'City')
	})

	it('names the input via aria-labelledby, and describes it via aria-describedby', () => {
		const { container } = renderUI(
			<>
				<span id="city-label">City</span>
				<span id="city-hint">Start typing</span>
				<Combobox aria-labelledby="city-label" aria-describedby="city-hint">
					<div>Option</div>
				</Combobox>
			</>,
		)

		const input = bySlot(container, 'combobox-input')

		expect(input).toHaveAttribute('aria-labelledby', 'city-label')

		expect(input).toHaveAttribute('aria-describedby', 'city-hint')
	})

	it('names the input and the listbox from aria-labelledby over aria-label', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<>
				<span id="town-label">Town</span>
				<Combobox aria-label="City" aria-labelledby="town-label">
					<ComboboxOption value="a">
						<ComboboxLabel>A</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
			</>,
		)

		const input = bySlot(container, 'combobox-input')

		expect(input).not.toHaveAttribute('aria-label')

		expect(input).toHaveAccessibleName('Town')

		await user.click(screen.getByRole('combobox'))

		const listbox = screen.getByRole('listbox')

		expect(listbox).not.toHaveAttribute('aria-label')

		expect(listbox).toHaveAccessibleName('Town')
	})

	it('names the input and the listbox from the Field label, then aria-labelledby', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<>
				<span id="city-hint">Nearest</span>
				<Field>
					<Label>City</Label>
					<Combobox aria-labelledby="city-hint">
						<ComboboxOption value="a">
							<ComboboxLabel>A</ComboboxLabel>
						</ComboboxOption>
					</Combobox>
				</Field>
			</>,
		)

		const labelId = bySlot(container, 'label')?.getAttribute('id')

		// The Field label joins one time, though Combobox renders an Input.
		expect(bySlot(container, 'combobox-input')).toHaveAttribute(
			'aria-labelledby',
			`${labelId} city-hint`,
		)

		expect(bySlot(container, 'combobox-input')).toHaveAccessibleName('City Nearest')

		await user.click(screen.getByRole('combobox'))

		expect(screen.getByRole('listbox')).toHaveAccessibleName('City Nearest')
	})

	it('names the listbox from aria-labelledby when no aria-label is given', async () => {
		const user = setupUser()

		renderUI(
			<>
				<span id="city-label">City</span>
				<Combobox aria-labelledby="city-label">
					<ComboboxOption value="a">
						<ComboboxLabel>A</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
			</>,
		)

		await user.click(screen.getByRole('combobox'))

		expect(screen.getByRole('listbox')).toHaveAttribute('aria-labelledby', 'city-label')
	})

	it.each([null, false, ''] as const)(
		'falls back to the default chevron when suffix is %p',
		(value) => {
			const { container } = renderUI(
				<Combobox suffix={value}>
					<div>Option</div>
				</Combobox>,
			)

			const suffix = bySlot(container, 'suffix')

			expect(suffix).toBeInTheDocument()

			// The chevron is a decorative mouse affordance, not a second button; the
			// input carries the combobox semantics.
			expect(suffix).not.toHaveAttribute('role', 'button')

			expect(suffix).toHaveAttribute('aria-hidden', 'true')

			expect(suffix?.querySelector('[data-slot="icon"]')).toBeInTheDocument()
		},
	)

	it('toggles the panel and shows a pointer cursor on the default chevron', async () => {
		const { container } = renderUI(
			<Combobox<string> displayValue={(v) => v}>
				<ComboboxOption value="a">A</ComboboxOption>
			</Combobox>,
		)

		const suffix = bySlot(container, 'suffix')

		// The chevron is a mouse-convenience affordance; cursor-pointer signals it.
		expect(suffix?.className).toContain('cursor-pointer')

		const icon = chevron(container)

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		// mousedown (not click) carries the toggle so focus never leaves the input.
		fireEvent.mouseDown(icon)

		expect(screen.getByRole('listbox')).toBeInTheDocument()

		fireEvent.mouseDown(icon)

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
	})

	it('gives the panel chrome no role around the listbox', () => {
		const { container } = renderUI(
			<Combobox<string> displayValue={(v) => v}>
				<ComboboxOption value="a">A</ComboboxOption>
			</Combobox>,
		)

		const suffix = getSlot(container, 'suffix')

		fireEvent.mouseDown(suffix)

		const panel = present(
			screen.getByRole('listbox').closest<HTMLElement>('[data-slot="popover-panel"]'),
			'popover-panel',
		)

		// An unnamed `group` adds a nameless container to the accessibility tree.
		expect(panel).not.toHaveAttribute('role')

		expect(screen.queryByRole('group')).toBeNull()
	})

	it('focuses the input and toggles the panel from a custom suffix', async () => {
		const { container } = renderUI(
			<Combobox<string> suffix={<span>pin</span>} displayValue={(v) => v}>
				<ComboboxOption value="a">A</ComboboxOption>
			</Combobox>,
		)

		const suffix = bySlot(container, 'suffix')

		if (!suffix) throw new Error('suffix slot not found')

		// Custom suffix content owns its semantics (e.g. a live Loading);
		// only the default chevron is hidden wholesale.
		expect(suffix).not.toHaveAttribute('aria-hidden')

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		fireEvent.mouseDown(suffix)

		expect(screen.getByRole('listbox')).toBeInTheDocument()

		expect(bySlot(container, 'combobox-input')).toHaveFocus()

		fireEvent.mouseDown(suffix)

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
	})

	it('threads the input name onto the open listbox', async () => {
		const { container } = renderUI(
			<Combobox<string> aria-label="City" displayValue={(v) => v}>
				<ComboboxOption value="a">A</ComboboxOption>
			</Combobox>,
		)

		fireEvent.mouseDown(chevron(container))

		expect(screen.getByRole('listbox', { name: 'City' })).toBeInTheDocument()
	})

	it('names the listbox from a wrapping Field Label (no explicit aria-label)', async () => {
		const { container } = renderUI(
			<Field>
				<Label>City</Label>
				<Combobox<string> displayValue={(v) => v}>
					<ComboboxOption value="a">A</ComboboxOption>
				</Combobox>
			</Field>,
		)

		fireEvent.mouseDown(chevron(container))

		expect(screen.getByRole('listbox', { name: 'City' })).toBeInTheDocument()
	})

	it('leaves the default chevron inert and not-allowed when disabled', () => {
		const { container } = renderUI(
			<Combobox<string> disabled displayValue={(v) => v}>
				<ComboboxOption value="a">A</ComboboxOption>
			</Combobox>,
		)

		const suffix = bySlot(container, 'suffix')

		fireEvent.mouseDown(chevron(container))

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		// The disabled input is a sibling, so the cursor flips via the frame group.
		expect(suffix?.className).toContain(
			'group-has-[:disabled,[data-disabled]]/control:cursor-not-allowed',
		)

		const frame = bySlot(container, 'control-frame')

		expect(frame?.contains(suffix ?? null)).toBe(true)

		expect(frame?.querySelector(':disabled')).toBe(bySlot(container, 'combobox-input'))
	})

	it('names the clear button with the label option', () => {
		renderUI(
			<Combobox<string> clearable={{ label: 'Clear stage' }} value="v1" displayValue={(v) => v}>
				<ComboboxOption value="v1">One</ComboboxOption>
			</Combobox>,
		)

		expect(screen.getByRole('button', { name: 'Clear stage' })).toBeInTheDocument()
	})

	it('shows a clear button only when clearable and a value is set', () => {
		const { container, rerender } = renderUI(
			<Combobox<string> clearable value="v1" displayValue={(v) => v}>
				<ComboboxOption value="v1">One</ComboboxOption>
			</Combobox>,
		)

		expect(screen.getByRole('button', { name: 'Clear selection' })).toBeInTheDocument()

		// No value → no clear affordance, falls back to the chevron suffix.
		rerender(
			<Combobox<string> clearable displayValue={(v) => v}>
				<ComboboxOption value="v1">One</ComboboxOption>
			</Combobox>,
		)

		expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()

		expect(bySlot(container, 'suffix')).toHaveAttribute('aria-hidden', 'true')
	})

	it('clears a single selection and refocuses the input on clear', () => {
		const onChange = vi.fn()

		const { container } = renderUI(
			<Combobox<string> clearable value="v1" displayValue={(v) => v} onValueChange={onChange}>
				<ComboboxOption value="v1">One</ComboboxOption>
			</Combobox>,
		)

		const clear = screen.getByRole('button', { name: 'Clear selection' })

		// The suffix slot around the button opens the menu on mousedown. The button
		// stops the press there, so the menu stays shut.
		fireEvent.mouseDown(clear)

		expect(getSlot(container, 'combobox-input')).toBeCollapsed()

		fireEvent.click(clear)

		// §7.3: a cleared single selection reports `null` (controlled with no
		// value), not `undefined` (which would read as uncontrolled if echoed).
		expect(onChange).toHaveBeenCalledWith(null)

		expect(document.activeElement).toBe(bySlot(container, 'combobox-input'))
	})

	it('hands onClear the input instead of refocusing it', () => {
		const onClear = vi.fn<(input: HTMLInputElement | null) => void>()

		// The one-liner the prop exists for: leave the field, so the clear doesn't
		// reopen the list it just emptied.
		const { container } = renderUI(
			<Combobox<string>
				clearable
				value="v1"
				displayValue={(v) => v}
				onClear={(input) => {
					onClear(input)

					input?.blur()
				}}
			>
				<ComboboxOption value="v1">One</ComboboxOption>
			</Combobox>,
		)

		const input = bySlot(container, 'combobox-input')

		// Focused first, as a user who typed or tabbed into the field would be. Wrapped,
		// because focus opens the menu: the state update the clear is about to undo.
		act(() => {
			input?.focus()
		})

		fireEvent.mouseDown(screen.getByRole('button', { name: 'Clear selection' }))

		fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))

		// The combobox's own input, so a consumer needs no ref of its own.
		expect(onClear).toHaveBeenCalledWith(input)

		expect(document.activeElement).not.toBe(input)

		expect(input).toBeCollapsed()

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
	})

	it('clears a multiple selection to an empty array', () => {
		const onChange = vi.fn()

		renderUI(
			<Combobox<string> multiple clearable value={['v1']} onValueChange={onChange}>
				<ComboboxOption value="v1">One</ComboboxOption>
			</Combobox>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))

		expect(onChange).toHaveBeenCalledWith([])
	})

	it('mounts virtualized options inside an open Combobox', () => {
		const options = Array.from({ length: 1_000 }, (_, i) => ({
			value: `v${i}`,
			label: `Option ${i}`,
		}))

		renderUI(
			<Combobox<string> open>
				<ComboboxOptions items={options} getKey={(o) => o.value}>
					{(o) => (
						<ComboboxOption value={o.value}>
							<ComboboxLabel>{o.label}</ComboboxLabel>
						</ComboboxOption>
					)}
				</ComboboxOptions>
			</Combobox>,
		)

		// Panel is in FloatingPortal; query document. jsdom has no layout, so we
		// don't drive react-virtual's windowing (CONVENTIONS §10.3); we pin the
		// structural contract it relies on instead.
		const virtual = bySlot(document.body, 'virtual-options')

		expect(virtual).toBeInTheDocument()

		// The list resolves its scroll parent from inside the listbox;
		// the slot must mount inside the open listbox for that lookup to land.
		expect(virtual?.closest('[role="listbox"]')).toBe(screen.getByRole('listbox'))
	})
})

describe('Combobox open state', () => {
	it('opens uncontrolled from defaultOpen, and a close reports through onOpenChange', async () => {
		const user = setupUser()

		const onOpenChange = vi.fn()

		renderUI(
			<Combobox defaultOpen aria-label="City" onOpenChange={onOpenChange}>
				<ComboboxOption value="paris">Paris</ComboboxOption>
			</Combobox>,
		)

		expect(screen.getByRole('listbox')).toBeInTheDocument()

		expect(onOpenChange).not.toHaveBeenCalled()

		await user.click(screen.getByRole('combobox'))

		await user.keyboard('{Escape}')

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('lets a controlled open win over defaultOpen', () => {
		renderUI(
			<Combobox open={false} defaultOpen aria-label="City" onOpenChange={() => {}}>
				<ComboboxOption value="paris">Paris</ComboboxOption>
			</Combobox>,
		)

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
	})
})

describe('Combobox controlled query', () => {
	const fruits = ['apple', 'apricot', 'banana']

	// Renders the fruits that match the deferred query.
	function Fruits() {
		const { deferredQuery } = useComboboxQuery()

		return fruits
			.filter((fruit) => fruit.startsWith(deferredQuery))
			.map((fruit) => (
				<ComboboxOption key={fruit} value={fruit}>
					<ComboboxLabel>{fruit}</ComboboxLabel>
				</ComboboxOption>
			))
	}

	// An owner that keeps each query that the combobox requests, except the
	// clear of a close when `keepOnClose` is set. A close reports the open
	// state before it requests the clear.
	function Owner({ keepOnClose = false }: { keepOnClose?: boolean }) {
		const [query, setQuery] = useState('')

		const closing = useRef(false)

		return (
			<Combobox<string>
				aria-label="Fruit"
				displayValue={(v) => v}
				capitalize={false}
				onOpenChange={(open) => {
					closing.current = !open
				}}
				query={query}
				onQueryChange={(next) => {
					if (keepOnClose && closing.current) return

					setQuery(next)
				}}
			>
				<Fruits />
			</Combobox>
		)
	}

	it('shows a query that the owner fills in, in place of the value, and filters on it', async () => {
		const user = setupUser()

		renderUI(
			<Combobox<string>
				aria-label="Fruit"
				defaultValue="banana"
				displayValue={(v) => v}
				capitalize={false}
				query="ap"
				onQueryChange={() => {}}
			>
				<Fruits />
			</Combobox>,
		)

		const input = screen.getByRole('combobox')

		expect(input).toHaveValue('ap')

		await user.click(input)

		expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
			'apple',
			'apricot',
		])
	})

	it('requests each keystroke and shows only the query that the owner keeps', async () => {
		const user = setupUser()

		const onQueryChange = vi.fn()

		renderUI(
			<Combobox<string> aria-label="Fruit" query="" onQueryChange={onQueryChange}>
				<Fruits />
			</Combobox>,
		)

		const input = screen.getByRole('combobox')

		await user.type(input, 'b')

		expect(onQueryChange).toHaveBeenCalledExactlyOnceWith('b')

		expect(input).toHaveValue('')
	})

	it('requests the clear of a close, as an uncontrolled query clears', async () => {
		const user = setupUser()

		renderUI(<Owner />)

		const input = screen.getByRole('combobox')

		await user.type(input, 'ap')

		expect(input).toHaveValue('ap')

		await user.keyboard('{Escape}')

		expect(input).toHaveValue('')
	})

	it('keeps a query that the owner holds across a close, and seeds the top match on the reopen', async () => {
		const user = setupUser()

		renderUI(<Owner keepOnClose />)

		const input = screen.getByRole('combobox')

		await user.type(input, 'ap')

		await user.keyboard('{Escape}')

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		expect(input).toHaveValue('ap')

		await user.click(document.body)

		await user.click(input)

		expect(input).toHaveValue('ap')

		await waitFor(() => {
			const activeId = input.getAttribute('aria-activedescendant')

			expect(activeId && document.getElementById(activeId)).toHaveTextContent('apple')
		})
	})

	it('shows the value again when the owner clears the query', () => {
		const { rerender } = renderUI(
			<Combobox<string>
				aria-label="Fruit"
				value="banana"
				displayValue={(v) => v}
				capitalize={false}
				query="ap"
				onQueryChange={() => {}}
			>
				<Fruits />
			</Combobox>,
		)

		const input = screen.getByRole('combobox')

		expect(input).toHaveValue('ap')

		rerender(
			<Combobox<string>
				aria-label="Fruit"
				value="banana"
				displayValue={(v) => v}
				capitalize={false}
				query=""
				onQueryChange={() => {}}
			>
				<Fruits />
			</Combobox>,
		)

		expect(input).toHaveValue('banana')
	})
})

// APG editable-combobox contract: DOM focus stays on the input while arrow keys
// move a *virtual* highlight, surfaced to assistive tech via the input's
// aria-activedescendant pointing at the active option's id, not by pulling
// focus onto the option.
describe('Combobox active-descendant keyboard model', () => {
	function renderTwoOptions() {
		return renderUI(
			<Combobox<string> displayValue={(v) => v} placeholder="Search">
				<ComboboxOption value="apple">
					<ComboboxLabel>Apple</ComboboxLabel>
				</ComboboxOption>
				<ComboboxOption value="apricot">
					<ComboboxLabel>Apricot</ComboboxLabel>
				</ComboboxOption>
			</Combobox>,
		)
	}

	it('keeps focus on the input and tracks the highlight via aria-activedescendant', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox')

		await user.click(input)

		screen.getByRole('listbox')

		// Nothing is highlighted until the user navigates.
		expect(input).not.toHaveAttribute('aria-activedescendant')

		await user.keyboard('{ArrowDown}')

		// Focus never leaves the input.
		expect(document.activeElement).toBe(input)

		const activeId = input.getAttribute('aria-activedescendant')

		expect(activeId).toBeTruthy()

		const active = activeId ? document.getElementById(activeId) : null

		expect(active).toHaveRole('option')

		expect(active).toHaveAttribute('data-active')
	})

	// jsdom measures no height, so a page moves the ten rows of the fallback.
	const PAGED_LABELS = Array.from({ length: 15 }, (_, index) => `Item ${index}`)

	it('moves the highlight one page on PageDown and PageUp', async () => {
		const user = setupUser()

		renderUI(
			<Combobox<string> placeholder="Search">
				{PAGED_LABELS.map((label) => (
					<ComboboxOption key={label} value={label}>
						<ComboboxLabel>{label}</ComboboxLabel>
					</ComboboxOption>
				))}
			</Combobox>,
		)

		const input = screen.getByRole('combobox')

		await user.click(input)

		await user.keyboard('{ArrowDown}{PageDown}')

		const options = screen.getAllByRole('option')

		expect(input).toHaveActiveDescendant(options[10])

		await user.keyboard('{PageDown}{PageUp}')

		expect(input).toHaveActiveDescendant(options[4])
	})

	it('re-anchors the highlight when options swap under an unchanged query', async () => {
		const user = setupUser()

		const { rerender } = renderUI(
			<Combobox<string> displayValue={(v) => v} placeholder="Search">
				<ComboboxOption key="apple" value="apple">
					<ComboboxLabel>Apple</ComboboxLabel>
				</ComboboxOption>
			</Combobox>,
		)

		const input = screen.getByRole('combobox')

		await user.click(input)

		screen.getByRole('listbox')

		await user.keyboard('{ArrowDown}')

		expect(input).toHaveAttribute('aria-activedescendant')

		// An async provider replaces the option set without the query changing
		// (e.g. address suggestions resolving); the highlighted node unmounts.
		rerender(
			<Combobox<string> displayValue={(v) => v} placeholder="Search">
				<ComboboxOption key="apricot" value="apricot">
					<ComboboxLabel>Apricot</ComboboxLabel>
				</ComboboxOption>
			</Combobox>,
		)

		// The reference must point at a mounted option, re-anchored to the top
		// match. Re-anchoring runs in a MutationObserver callback (a microtask
		// after the swap commits), so the assertions poll.
		await waitFor(() => {
			const activeId = input.getAttribute('aria-activedescendant')

			expect(activeId).toBeTruthy()

			const active = document.getElementById(activeId as string)

			expect(active).toHaveRole('option')

			expect(active).toHaveAttribute('data-active')
		})
	})

	// Async rows, such as address suggestions, arrive after the query changed. The
	// seed of the filter change found no row, so the first row that mounts takes it.
	// Enter then picks that row and does not submit the form.
	it('highlights the top match when rows arrive after a filter change that found none', async () => {
		const user = setupUser()

		const { rerender } = renderUI(
			<Combobox<string> displayValue={(v) => v} placeholder="Search">
				{null}
			</Combobox>,
		)

		const input = screen.getByRole('combobox')

		await user.type(input, 'ap')

		expect(input).not.toHaveAttribute('aria-activedescendant')

		rerender(
			<Combobox<string> displayValue={(v) => v} placeholder="Search">
				<ComboboxOption value="apple">
					<ComboboxLabel>Apple</ComboboxLabel>
				</ComboboxOption>
			</Combobox>,
		)

		const apple = screen.getByRole('option', { name: 'Apple' })

		await waitFor(() => expect(input).toHaveActiveDescendant(apple))

		expect(apple).toHaveAttribute('data-active')
	})

	// A seeded highlight follows the top match, but an arrow key makes the
	// highlight the user's. A new top match then does not take it.
	it('keeps a highlight that an arrow key moved when a new top match mounts', async () => {
		const user = setupUser()

		const fruits = (labels: string[]) => (
			<Combobox<string> displayValue={(v) => v} placeholder="Search">
				{labels.map((label) => (
					<ComboboxOption key={label} value={label}>
						<ComboboxLabel>{label}</ComboboxLabel>
					</ComboboxOption>
				))}
			</Combobox>
		)

		const { rerender } = renderUI(fruits(['Apple', 'Apricot']))

		const input = screen.getByRole('combobox')

		await user.type(input, 'ap')

		await user.keyboard('{ArrowDown}')

		const apricot = screen.getByRole('option', { name: 'Apricot' })

		expect(input).toHaveActiveDescendant(apricot)

		rerender(fruits(['Ape', 'Apple', 'Apricot']))

		// The observer runs in a microtask after the commit.
		await act(async () => {})

		expect(input).toHaveActiveDescendant(apricot)

		expect(apricot).toHaveAttribute('data-active')
	})

	it('moves the highlight to the top match when the query changes', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox')

		await user.type(input, 'ap')

		const [first] = screen.getAllByRole('option')

		expect(first).toHaveAttribute('data-active')

		expect(input).toHaveActiveDescendant(first)
	})

	// A phone has no hover. The reader taps an option there, so a highlight on the
	// top match looks like an option that they picked.
	it('leaves the highlight clear when the query changes on a device with no hover', async () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY)

		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox')

		await user.type(input, 'ap')

		const options = screen.getAllByRole('option')

		expect(input).not.toHaveAttribute('aria-activedescendant')

		for (const option of options) expect(option).not.toHaveAttribute('data-active')

		// An arrow key still sets the highlight, on the first option.
		await user.keyboard('{ArrowDown}')

		expect(input).toHaveActiveDescendant(options[0])
	})

	it('clears aria-activedescendant when the menu closes', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox')

		await user.click(input)

		screen.getByRole('listbox')

		await user.keyboard('{ArrowDown}')

		expect(input).toHaveAttribute('aria-activedescendant')

		await user.keyboard('{Escape}')

		expect(input).not.toHaveAttribute('aria-activedescendant')
	})

	it('reopens the closed menu on ArrowDown while the input stays focused', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox')

		await user.click(input)

		screen.getByRole('listbox')

		// Escape closes the menu but leaves focus on the input.
		await user.keyboard('{Escape}')

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		expect(document.activeElement).toBe(input)

		// ArrowDown reopens it (APG: Down Arrow opens the listbox) without the
		// chevron, the only prior reopen affordance.
		await user.keyboard('{ArrowDown}')

		expect(screen.getByRole('listbox')).toBeInTheDocument()
	})

	// A pick keeps focus on the input, so a click that follows gets no focus event
	// to open the menu from. The press on the focused input must open it.
	it('reopens the closed menu on a click after a selection', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox')

		await user.click(input)

		await user.click(screen.getByRole('option', { name: 'Apricot' }))

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		expect(document.activeElement).toBe(input)

		await user.click(input)

		expect(screen.getByRole('listbox')).toBeInTheDocument()
	})

	it('reopens the menu on a click after Escape closes it', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox')

		await user.click(input)

		await user.keyboard('{Escape}')

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		await user.click(input)

		expect(screen.getByRole('listbox')).toBeInTheDocument()
	})

	it('keeps the menu open on a click into the input while it is open', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox')

		await user.click(input)

		await user.click(input)

		expect(screen.getByRole('listbox')).toBeInTheDocument()
	})

	it('seats the highlight on the selected option when ArrowDown reopens a single-mode menu', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox')

		await user.click(input)

		screen.getByRole('listbox')

		// Select Apricot; single-mode closeOnSelect closes the menu but keeps focus.
		await user.click(screen.getByRole('option', { name: 'Apricot' }))

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		expect(document.activeElement).toBe(input)

		// Reopening with ArrowDown lands the highlight on the current selection,
		// not an empty highlight: the first Down keeps the user on their value.
		await user.keyboard('{ArrowDown}')

		screen.getByRole('listbox')

		const activeId = input.getAttribute('aria-activedescendant')

		expect(activeId).toBeTruthy()

		expect(document.getElementById(activeId as string)).toBe(
			screen.getByRole('option', { name: 'Apricot' }),
		)

		const selected = screen.getByRole('option', { name: 'Apricot' })

		expect(selected).toHaveAttribute('data-selected')

		expect(selected).toHaveAttribute('data-active')
	})

	it('opens the closed menu on ArrowUp once the caret sits at the text start', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox') as HTMLInputElement

		await user.click(input)

		screen.getByRole('listbox')

		// Select Apricot; the menu closes, focus stays, and the caret lands at the
		// end of the displayed value.
		await user.click(screen.getByRole('option', { name: 'Apricot' }))

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		// ArrowUp from anywhere but the start belongs to the textbox (caret to start),
		// so the menu stays closed.
		input.setSelectionRange(input.value.length, input.value.length)

		expect(fireEvent.keyDown(input, { key: 'ArrowUp' })).toBe(true)

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		// From the start, ArrowUp opens the menu (APG editable combobox).
		input.setSelectionRange(0, 0)

		fireEvent.keyDown(input, { key: 'ArrowUp' })

		expect(screen.getByRole('listbox')).toBeInTheDocument()
	})

	it('leaves ArrowDown to the textbox while the caret sits mid-value', async () => {
		const user = setupUser()

		renderTwoOptions()

		const input = screen.getByRole('combobox') as HTMLInputElement

		await user.click(input)

		screen.getByRole('listbox')

		await user.click(screen.getByRole('option', { name: 'Apricot' }))

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		// Caret mid-value: ArrowDown moves it to the end natively (default not
		// prevented) rather than opening the menu.
		input.setSelectionRange(1, 1)

		expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true)

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
	})

	// Clicking an option must not pull focus off the input; otherwise single-select
	// (which closes on select) would drop focus to <body> when the panel unmounts.
	it('keeps focus on the input when an option is clicked', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		renderUI(
			<Combobox<string> displayValue={(v) => v} placeholder="Search" onValueChange={onChange}>
				<ComboboxOption value="apple">
					<ComboboxLabel>Apple</ComboboxLabel>
				</ComboboxOption>
				<ComboboxOption value="apricot">
					<ComboboxLabel>Apricot</ComboboxLabel>
				</ComboboxOption>
			</Combobox>,
		)

		const input = screen.getByRole('combobox')

		await user.click(input)

		screen.getByRole('listbox')

		await user.click(screen.getByRole('option', { name: 'Apple' }))

		expect(onChange).toHaveBeenCalledWith('apple')

		expect(document.activeElement).toBe(input)
	})

	// Regression: a controlled value cleared back to `undefined` flipped
	// useControllable to uncontrolled, resurfacing the stale internal value;
	// deselecting then took two clicks.
	it('deselects a nullable controlled selection on the first click', async () => {
		const user = setupUser()

		function ControlledNullable() {
			const [selected, setSelected] = useState<string | null>(null)

			return (
				<Combobox<string>
					nullable
					value={selected}
					onValueChange={setSelected}
					displayValue={(v) => v}
				>
					<ComboboxOption value="apple">
						<ComboboxLabel>Apple</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
			)
		}

		const { container } = renderUI(<ControlledNullable />)

		const input = screen.getByRole('combobox')

		await user.click(input)

		screen.getByRole('listbox')

		await user.click(screen.getByRole('option', { name: 'Apple' }))

		// `capitalize` defaults on, so the resolved display value renders
		// first-word-capitalized in the input's DOM value (the underlying
		// selection stays 'apple').
		expect(input).toHaveValue('Apple')

		// Focus stayed on the input, so reopen via the chevron.
		fireEvent.mouseDown(chevron(container))

		screen.getByRole('listbox')

		await user.click(screen.getByRole('option', { name: 'Apple' }))

		expect(input).toHaveValue('')
	})

	it('binds the selected value to a Form field by name', async () => {
		const user = setupUser()

		const onSubmit = vi.fn()

		renderUI(
			<Form defaultValues={{ fruit: undefined }} onSubmit={onSubmit}>
				<Combobox<string> name="fruit" displayValue={(v) => v} placeholder="Search">
					<ComboboxOption value="apple">
						<ComboboxLabel>Apple</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
				<button type="submit">Submit</button>
			</Form>,
		)

		await user.click(screen.getByRole('combobox'))

		screen.getByRole('listbox')

		await user.click(screen.getByRole('option', { name: 'Apple' }))

		await user.click(screen.getByRole('button', { name: 'Submit' }))

		expect(onSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ fruit: 'apple' }),
			expect.anything(),
		)
	})

	// The panel half of the condition (focus moving *into* the floating panel
	// does not touch) is pinned in use-combobox-input.test.ts: the global
	// floating-ui mock keeps `refs.floating` empty, so the containment guard
	// is unreachable from the rendered component.
	it('marks the form field touched when focus leaves the combobox', async () => {
		const user = setupUser()

		renderUI(
			<Form defaultValues={{ fruit: undefined }}>
				<Combobox<string> name="fruit" displayValue={(v) => v} placeholder="Search">
					<ComboboxOption value="apple">
						<ComboboxLabel>Apple</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
				<FieldProbe name="fruit" />
			</Form>,
		)

		const input = screen.getByRole('combobox')

		await user.click(input)

		screen.getByRole('listbox')

		expect(getFieldProbe('fruit')).toHaveAttribute('data-touched', 'false')

		await user.tab()

		expect(getFieldProbe('fruit')).toHaveAttribute('data-touched', 'true')
	})
})

// The seam of the observer that re-anchors the highlight. A plain-object source
// takes the place of the one that `VirtualOptions` registers, so no virtualizer
// runs (CONVENTIONS §10.3).
describe('followOptions', () => {
	let lists = 0

	/** An attached list of option rows and its input, as the panel and the trigger hold them. */
	function makeList(labels: string[]) {
		const scope = `reanchor-${lists++}`

		const node = attach(document.createElement('div'))

		const rows = labels.map((label) => {
			const row = document.createElement('div')

			row.setAttribute('role', 'option')

			row.id = `${scope}-${label}`

			node.append(row)

			return row
		})

		const input = attach(document.createElement('input'))

		return { node, rows, input }
	}

	function makeSource(count: number): VirtualItemSource {
		return { count, getKey: (index) => `opt-${index}`, scrollToIndex: vi.fn() }
	}

	/** Puts the highlight on `row`, as a seed or an arrow key does. */
	function highlight(input: HTMLInputElement, row: HTMLElement) {
		row.setAttribute('data-active', '')

		input.setAttribute('aria-activedescendant', row.id)
	}

	function reanchor(
		node: HTMLElement,
		input: HTMLInputElement,
		options: { origin: HighlightOrigin; source?: VirtualItemSource; activeIndex?: number },
	) {
		const activeIndexRef = { current: options.activeIndex ?? -1 }

		const originRef = { current: options.origin }

		followOptions(node, options.source ?? null, activeIndexRef, { current: input }, originRef)

		return { activeIndexRef, originRef }
	}

	// A plain open leaves the highlight empty. A scroll changes the rows of the
	// window, and that must not seed row 0, scroll back to it, and arm Enter.
	it('keeps an empty highlight empty when the window of a source changes', () => {
		const { node, input } = makeList([])

		const source = makeSource(50)

		const { activeIndexRef } = reanchor(node, input, { origin: 'empty', source })

		expect(activeIndexRef.current).toBe(-1)

		expect(input).not.toHaveAttribute('aria-activedescendant')

		expect(source.scrollToIndex).not.toHaveBeenCalled()
	})

	it('seeds the top match when rows mount after a filter change that seeded nothing', () => {
		const { node, rows, input } = makeList(['apple', 'apricot'])

		reanchor(node, input, { origin: 'seeded' })

		expect(input).toHaveActiveDescendant(rows[0])

		expect(rows[0]).toHaveAttribute('data-active')
	})

	it('seeds the top match of a source after a filter change that seeded nothing', () => {
		const { node, input } = makeList([])

		const { activeIndexRef } = reanchor(node, input, { origin: 'seeded', source: makeSource(50) })

		expect(activeIndexRef.current).toBe(0)

		expect(input).toHaveAttribute('aria-activedescendant', 'opt-0')
	})

	// The create row goes after the matches, so a match that mounts is the new top.
	it('moves a seeded highlight to a new top match that mounts above it', () => {
		const { node, rows, input } = makeList(['apple', 'create'])

		const [apple, create] = rows

		highlight(input, create as HTMLElement)

		reanchor(node, input, { origin: 'seeded' })

		expect(input).toHaveActiveDescendant(apple)

		expect(apple).toHaveAttribute('data-active')

		expect(create).not.toHaveAttribute('data-active')
	})

	// A result set with no match empties the list. The next result set must get
	// the top match again.
	it('seeds the next rows after the swap that dropped the row of the highlight', () => {
		const { node, rows, input } = makeList(['old'])

		highlight(input, rows[0] as HTMLElement)

		rows[0]?.remove()

		const { originRef } = reanchor(node, input, { origin: 'moved' })

		expect(input).not.toHaveAttribute('aria-activedescendant')

		expect(originRef.current).toBe('seeded')

		const next = document.createElement('div')

		next.setAttribute('role', 'option')

		next.id = `${rows[0]?.id}-next`

		node.append(next)

		followOptions(node, null, { current: -1 }, { current: input }, originRef)

		expect(input).toHaveActiveDescendant(next)
	})

	it('keeps a highlight that the user moved while its row stays', () => {
		const { node, rows, input } = makeList(['apple', 'apricot'])

		highlight(input, rows[1] as HTMLElement)

		const { originRef } = reanchor(node, input, { origin: 'moved' })

		expect(input).toHaveActiveDescendant(rows[1])

		expect(rows[0]).not.toHaveAttribute('data-active')

		expect(originRef.current).toBe('moved')
	})

	it('keeps a highlight that the user moved inside the count of a source', () => {
		const { node, input } = makeList([])

		const source = makeSource(50)

		const { activeIndexRef } = reanchor(node, input, { origin: 'moved', source, activeIndex: 3 })

		expect(activeIndexRef.current).toBe(3)

		expect(source.scrollToIndex).not.toHaveBeenCalled()
	})

	it('marks a row of a source again when it mounts again, and leaves a pressed button', () => {
		const { node, rows, input } = makeList(['apple', 'pear'])

		const apple = rows[0] as HTMLElement

		const pear = rows[1] as HTMLElement

		apple.id = 'opt-3'

		pear.id = 'opt-4'

		const pressed = document.createElement('span')

		pressed.dataset.active = ''

		apple.append(pressed)

		input.setAttribute('aria-activedescendant', 'opt-4')

		const { activeIndexRef } = reanchor(node, input, {
			origin: 'moved',
			source: makeSource(50),
			activeIndex: 3,
		})

		expect(activeIndexRef.current).toBe(4)

		expect(pear).toHaveAttribute('data-active')

		expect(pressed).toHaveAttribute('data-active')
	})

	it('leaves a seeded highlight clear on a device with no hover', () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY)

		const { node, rows, input } = makeList(['apple'])

		reanchor(node, input, { origin: 'seeded' })

		expect(input).not.toHaveAttribute('aria-activedescendant')

		expect(rows[0]).not.toHaveAttribute('data-active')
	})

	// The seed passes over a disabled top row. When the window changes, the
	// highlight on the next row is still the top match, so the list does not
	// scroll back to it.
	it('keeps a seeded highlight on the first enabled index of a source', () => {
		const { node, input } = makeList([])

		const source: VirtualItemSource = { ...makeSource(50), isDisabled: (index) => index === 0 }

		input.setAttribute('aria-activedescendant', 'opt-1')

		const { activeIndexRef } = reanchor(node, input, { origin: 'seeded', source, activeIndex: 1 })

		expect(activeIndexRef.current).toBe(1)

		expect(source.scrollToIndex).not.toHaveBeenCalled()
	})
})

// The seam of the arrow-key open under a registered source. A plain-object
// source takes the place of the one that `VirtualOptions` registers, so no
// virtualizer runs (CONVENTIONS §10.3).
describe('highlightSelection', () => {
	function seat(isDisabled: (index: number) => boolean) {
		const node = attach(document.createElement('div'))

		const input = attach(document.createElement('input'))

		const source: VirtualItemSource = {
			count: 3,
			getKey: (index) => `seat-${index}`,
			isDisabled,
			scrollToIndex: vi.fn(),
		}

		const activeIndexRef = { current: -1 }

		highlightSelection(node, source, false, activeIndexRef, { current: input })

		return { input, activeIndexRef }
	}

	// Enter clicks the seated row, and a disabled option drops the click.
	it('seats the first enabled index of a source', () => {
		const { input, activeIndexRef } = seat((index) => index === 0)

		expect(activeIndexRef.current).toBe(1)

		expect(input).toHaveAttribute('aria-activedescendant', 'seat-1')
	})

	it('seats no index when the source holds no enabled index', () => {
		const { input, activeIndexRef } = seat(() => true)

		expect(activeIndexRef.current).toBe(-1)

		expect(input).not.toHaveAttribute('aria-activedescendant')
	})
})

// aria-selected stays the stored value; a multi-select listbox must declare
// aria-multiselectable for AT to interpret multiple selected options correctly.
describe('Combobox listbox selection semantics', () => {
	async function openListbox(multiple: boolean) {
		const user = setupUser()

		renderUI(
			<Combobox<string> multiple={multiple} placeholder="Search">
				<ComboboxOption value="apple">
					<ComboboxLabel>Apple</ComboboxLabel>
				</ComboboxOption>
			</Combobox>,
		)

		await user.click(screen.getByRole('combobox'))

		return screen.getByRole('listbox')
	}

	it('marks the listbox aria-multiselectable when multiple', async () => {
		const listbox = await openListbox(true)

		expect(listbox).toHaveAttribute('aria-multiselectable', 'true')
	})

	it('omits aria-multiselectable for single select', async () => {
		const listbox = await openListbox(false)

		expect(listbox).not.toHaveAttribute('aria-multiselectable')
	})
})

// A multiple pick ends editing, and the re-render writes the resting display
// into the input. A write of a different value moves the caret to the end and
// clears the text selection. The selection must come after that write, or the
// next key appends to the display and searches for "Texasu".
describe('Combobox multiple pick', () => {
	it('selects the resting display that the pick writes, so the next key replaces it', async () => {
		const user = setupUser()

		renderUI(
			<Combobox<string> multiple displayValue={(v) => v} placeholder="Search">
				<ComboboxOption value="texas">
					<ComboboxLabel>Texas</ComboboxLabel>
				</ComboboxOption>
				<ComboboxOption value="utah">
					<ComboboxLabel>Utah</ComboboxLabel>
				</ComboboxOption>
			</Combobox>,
		)

		const input = screen.getByRole<HTMLInputElement>('combobox')

		await user.click(input)

		await user.click(screen.getByRole('option', { name: 'Texas' }))

		expect(input).toHaveValue('Texas')

		expect(document.activeElement).toBe(input)

		expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'Texas'.length])

		await user.keyboard('u')

		expect(input).toHaveValue('u')
	})
})

// The `capitalize` default formats string option labels in JS at render, so
// the accessible name matches the visual: first word only, rest untouched.
describe('Combobox capitalize', () => {
	it('capitalizes only the first word of a string option label', () => {
		renderUI(
			<Combobox<string> open>
				<ComboboxOption value="a">
					<ComboboxLabel>red apple</ComboboxLabel>
				</ComboboxOption>
			</Combobox>,
		)

		expect(screen.getByRole('option', { name: 'Red apple' })).toBeInTheDocument()
	})

	it('renders string option labels as authored when capitalize is off', () => {
		renderUI(
			<Combobox<string> open capitalize={false}>
				<ComboboxOption value="a">
					<ComboboxLabel>red apple</ComboboxLabel>
				</ComboboxOption>
			</Combobox>,
		)

		expect(screen.getByRole('option', { name: 'red apple' })).toBeInTheDocument()
	})
})

describe('ComboboxPanel', () => {
	/** An open panel with inert props. The overrides go last. */
	function panel(
		overrides: Partial<ComponentProps<typeof ComboboxPanel>> = {},
		children: ReactNode = <div>panel child</div>,
	) {
		return (
			<ComboboxPanel
				id="cb"
				open
				editing={false}
				multiple={false}
				loading={false}
				emptyText="No results"
				glass={false}
				size="md"
				floatingStyles={{}}
				getFloatingProps={() => ({})}
				optionsRef={null}
				setFloating={() => {}}
				reference={() => null}
				scrollToSelected={() => {}}
				flushPending={() => {}}
				onClose={() => {}}
				{...overrides}
			>
				{children}
			</ComboboxPanel>
		)
	}

	/** Renders {@link panel} with these overrides and children. */
	function renderPanel(
		overrides?: Partial<ComponentProps<typeof ComboboxPanel>>,
		children?: ReactNode,
	) {
		return renderUI(panel(overrides, children))
	}

	// With the compiler off, a new callback ref on each render detaches and
	// attaches again at each commit. Each keystroke then scrolls the selected row
	// back into view.
	it('attaches the floating node and scrolls to the selection once for each mount', () => {
		const setFloating = vi.fn()

		const scrollToSelected = vi.fn()

		const { rerender } = renderPanel({ setFloating, scrollToSelected })

		rerender(panel({ editing: true, setFloating, scrollToSelected }))

		rerender(panel({ setFloating, scrollToSelected }))

		expect(scrollToSelected).toHaveBeenCalledExactlyOnceWith(expect.any(HTMLDivElement))

		expect(setFloating).toHaveBeenCalledTimes(1)
	})

	// Focus can be on the panel itself: a press on its scrollbar, or a call to
	// `focus()`. The escape layer of a Dialog or a Drawer around the combobox
	// ignores only a press that is consumed.
	it('consumes the Escape press that closes it', () => {
		const onClose = vi.fn()

		renderPanel({ onClose })

		expect(fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' })).toBe(false)

		expect(onClose).toHaveBeenCalledTimes(1)
	})

	it('ignores non-Escape keys', () => {
		const onClose = vi.fn()

		renderPanel({ onClose })

		fireEvent.keyDown(screen.getByRole('listbox'), { key: 'ArrowDown' })

		expect(onClose).not.toHaveBeenCalled()
	})

	// DOM focus stays on the input (active descendant). A press on the panel chrome
	// must not move focus into the panel, because the input then gets no keys.
	it('cancels a press on the panel chrome outside an option row', () => {
		renderPanel()

		expect(fireEvent.mouseDown(screen.getByText('No results'))).toBe(false)

		expect(fireEvent.mouseDown(screen.getByRole('listbox'))).toBe(false)

		expect(fireEvent.mouseDown(getSlot(document.body, 'popover-panel'))).toBe(false)
	})

	it('leaves a press on the panel scrollbar uncanceled', () => {
		renderPanel()

		const panel = getSlot(document.body, 'popover-panel')

		// jsdom does no layout, so the panel gets a vertical overflow from stubs.
		panel.style.overflowY = 'auto'

		mockDomGeometry(panel, {
			clientWidth: 100,
			clientHeight: 100,
			scrollWidth: 100,
			scrollHeight: 500,
		})

		const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })

		Object.defineProperty(press, 'offsetX', { value: 110 })

		Object.defineProperty(press, 'offsetY', { value: 50 })

		expect(panel.dispatchEvent(press)).toBe(true)
	})

	// role="listbox" may only own option/group children (aria-required-children,
	// WCAG 4.1.2); the "No results" line sits beside the listbox, not
	// inside it. The id stays on the listbox so aria-controls resolves correctly.
	it('keeps the listbox owning only options, with the empty message a sibling', () => {
		renderPanel(
			{},
			<div role="option" tabIndex={-1}>
				Alpha
			</div>,
		)

		const listbox = screen.getByRole('listbox')

		expect(listbox).toHaveAttribute('id', 'cb')

		expect(within(listbox).queryByText('No results')).not.toBeInTheDocument()

		const empty = screen.getByText('No results')

		// Plain text: the announcer speaks the status, so a live line would speak it two times.
		expect(empty.tagName).toBe('P')

		expect(listbox.contains(empty)).toBe(false)
	})
})

const FRUITS = ['Apple', 'Banana']

/** The consumer-driven filter of the options, as a combobox writes it. */
function MatchingFruits() {
	const { deferredQuery } = useComboboxQuery()

	return FRUITS.filter((name) => name.toLowerCase().includes(deferredQuery.toLowerCase())).map(
		(name) => (
			<ComboboxOption key={name} value={name}>
				{name}
			</ComboboxOption>
		),
	)
}

// The panel mounts with each open, and the "No results" line only changes its
// display. A screen reader speaks neither, so the shared announcer speaks the
// status (WCAG 4.1.3).
describe('Combobox no-results status', () => {
	it('speaks "No results" when a query leaves the open list empty', async () => {
		const user = setupUser()

		renderUI(
			<Combobox aria-label="Fruit">
				<MatchingFruits />
			</Combobox>,
		)

		await user.click(screen.getByRole('combobox'))

		expect(screen.getAllByRole('option')).toHaveLength(2)

		await user.keyboard('zz')

		await expectAnnouncement('No results')
	})

	it('speaks "No results" when the list opens with no option', async () => {
		const user = setupUser()

		renderUI(<Combobox aria-label="Fruit">{null}</Combobox>)

		await user.click(screen.getByRole('combobox'))

		await expectAnnouncement('No results')
	})

	it('speaks nothing while the open list holds options', async () => {
		const user = setupUser()

		renderUI(
			<Combobox aria-label="Fruit">
				<MatchingFruits />
			</Combobox>,
		)

		await user.click(screen.getByRole('combobox'))

		await user.keyboard('a')

		await flushAnnouncer()

		expect(liveRegion()?.textContent ?? '').not.toContain('No results')
	})
})

describe('Combobox loading', () => {
	it('says "Loading" in place of "No results" while the empty list loads', async () => {
		const user = setupUser()

		renderUI(
			<Combobox aria-label="Fruit" loading>
				{null}
			</Combobox>,
		)

		await user.click(screen.getByRole('combobox'))

		expect(screen.getByRole('listbox')).toHaveAttribute('aria-busy', 'true')

		expect(screen.getByText('Loading')).toBeInTheDocument()

		expect(screen.queryByText('No results')).not.toBeInTheDocument()

		await expectAnnouncement('Loading')
	})

	it('keeps the options that the list holds while it loads', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<Combobox aria-label="Fruit" loading onValueChange={onValueChange}>
				<MatchingFruits />
			</Combobox>,
		)

		await user.click(screen.getByRole('combobox'))

		await user.click(screen.getByRole('option', { name: 'Banana' }))

		expect(onValueChange).toHaveBeenCalledWith('Banana')
	})

	it('is not busy without the prop', async () => {
		const user = setupUser()

		renderUI(<Combobox aria-label="Fruit">{null}</Combobox>)

		await user.click(screen.getByRole('combobox'))

		expect(screen.getByRole('listbox')).not.toHaveAttribute('aria-busy')
	})
})

describe('Combobox + Control', () => {
	it('surfaces invalid state from an enclosing Control', () => {
		const { container } = renderUI(
			<Control severity="error">
				<Combobox>
					<ComboboxOption value="a">
						<ComboboxLabel>A</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
			</Control>,
		)

		const input = bySlot(container, 'combobox-input')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(input).toHaveAttribute('data-invalid')
	})

	it('points aria-describedby at the control description and message', () => {
		const { container } = renderUI(
			<Control id="status" severity="error">
				<Description>Choose one</Description>
				<Combobox>
					<ComboboxOption value="a">
						<ComboboxLabel>A</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
				<Message>Required</Message>
			</Control>,
		)

		const describedBy = bySlot(container, 'combobox-input')?.getAttribute('aria-describedby')

		expect(describedBy).toContain('status-description')

		expect(describedBy).toContain('status-error')
	})

	// The default 'off' applies only when no prop and no Control value set the
	// attribute. A parameter default would hide the Control value.
	it.for([
		[
			'takes autoComplete from an enclosing Control over the default',
			'address-level2',
			undefined,
			'address-level2',
		],
		[
			'takes autoComplete from the prop over an enclosing Control',
			'address-level2',
			'country-name',
			'country-name',
		],
		[
			'sets autoComplete to "off" when no prop and no Control value set it',
			undefined,
			undefined,
			'off',
		],
	] as const)('%s', ([, control, prop, expected]) => {
		const { container } = renderUI(
			<Control autoComplete={control}>
				<Combobox aria-label="City" autoComplete={prop}>
					<ComboboxOption value="a">A</ComboboxOption>
				</Combobox>
			</Control>,
		)

		expect(bySlot(container, 'combobox-input')).toHaveAttribute('autocomplete', expected)
	})
})

describe('Combobox required', () => {
	it('surfaces required and aria-required on the input from the prop', () => {
		const { container } = renderUI(
			<Combobox required aria-label="City">
				<ComboboxOption value="a">A</ComboboxOption>
			</Combobox>,
		)

		const input = getSlot<HTMLInputElement>(container, 'combobox-input')

		expect(input).toBeRequired()

		expect(input).toHaveAttribute('aria-required', 'true')
	})

	// B04-C03: with no `displayValue`, a selection leaves the text input empty.
	// The selection satisfies the field, so the native check must pass.
	it('passes the native required check with a selection and an empty input', () => {
		const { container } = renderUI(
			<form>
				<Combobox required aria-label="City" defaultValue="a">
					<ComboboxOption value="a">A</ComboboxOption>
				</Combobox>
			</form>,
		)

		const input = getSlot<HTMLInputElement>(container, 'combobox-input')

		expect(input.value).toBe('')

		expect(input.checkValidity()).toBe(true)

		expect(input).toHaveAttribute('aria-required', 'true')
	})

	// A typed query is not a selection. The input must stay natively invalid while it
	// shows text and nothing is selected.
	it('fails the native required check with typed text and no selection', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<form>
				<Combobox required aria-label="City">
					<ComboboxOption value="a">A</ComboboxOption>
				</Combobox>
			</form>,
		)

		const input = getSlot<HTMLInputElement>(container, 'combobox-input')

		await user.type(input, 'Ber')

		expect(input.value).toBe('Ber')

		expect(input.checkValidity()).toBe(false)
	})

	it('resolves required from an enclosing Control', () => {
		const { container } = renderUI(
			<Control required>
				<Combobox aria-label="City">
					<ComboboxOption value="a">A</ComboboxOption>
				</Combobox>
			</Control>,
		)

		const input = getSlot(container, 'combobox-input')

		expect(input).toBeRequired()

		expect(input).toHaveAttribute('aria-required', 'true')
	})
})

describe('Combobox readOnly', () => {
	it('marks the input read-only without disabling it', () => {
		const { container } = renderUI(
			<Combobox readOnly aria-label="City">
				<ComboboxOption value="a">A</ComboboxOption>
			</Combobox>,
		)

		const input = getSlot<HTMLInputElement>(container, 'combobox-input')

		expect(input).toHaveAttribute('readonly')

		expect(input).toHaveAttribute('aria-readonly', 'true')

		// Read-only stays focusable (unlike disabled).
		expect(input).not.toBeDisabled()
	})

	it('does not open the menu via the chevron or keyboard while read-only', () => {
		const { container } = renderUI(
			<Combobox readOnly aria-label="City">
				<ComboboxOption value="a">A</ComboboxOption>
			</Combobox>,
		)

		fireEvent.mouseDown(chevron(container))

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		fireEvent.keyDown(getSlot<HTMLInputElement>(container, 'combobox-input'), { key: 'ArrowDown' })

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
	})

	// B04-C07: a controlled `open` shows the panel past the open guard, so the
	// guard must also block the selection, as in Listbox.
	it.each([
		['read-only', { readOnly: true }],
		['disabled', { disabled: true }],
	])('does not commit an option under a controlled open while %s', (_, lock) => {
		const onValueChange = vi.fn()

		renderUI(
			<Combobox {...lock} open aria-label="City" onValueChange={onValueChange}>
				<ComboboxOption value="paris">Paris</ComboboxOption>
			</Combobox>,
		)

		fireEvent.click(screen.getByRole('option', { name: 'Paris' }))

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('resolves readOnly from an enclosing Control', () => {
		const { container } = renderUI(
			<Control readOnly>
				<Combobox aria-label="City">
					<ComboboxOption value="a">A</ComboboxOption>
				</Combobox>
			</Control>,
		)

		expect(bySlot(container, 'combobox-input')).toHaveAttribute('aria-readonly', 'true')
	})

	it('still submits the bound value through a Form', async () => {
		const onSubmit = vi.fn()

		renderUI(
			<Form defaultValues={{ city: 'paris' }} onSubmit={onSubmit}>
				<Combobox readOnly name="city" aria-label="City" displayValue={(v) => String(v)}>
					<ComboboxOption value="paris">Paris</ComboboxOption>
				</Combobox>
				<button type="submit">Submit</button>
			</Form>,
		)

		// The submit handler awaits `onSubmit`, so the async `act` holds its update.
		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
		})

		expect(onSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ city: 'paris' }),
			expect.anything(),
		)
	})
})

// A disabled `<fieldset>` disables the input natively and sets no prop. The
// Form uses it as its lock while it submits.
describe('Combobox in a disabled fieldset', () => {
	it('does not open the menu on a press on the chevron', () => {
		const { container } = renderUI(
			<Fieldset disabled>
				<Combobox aria-label="City">
					<ComboboxOption value="paris">Paris</ComboboxOption>
				</Combobox>
			</Fieldset>,
		)

		fireEvent.mouseDown(chevron(container))

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
	})

	// The panel is in a portal outside the fieldset, so the option click
	// reaches its handler.
	it('does not commit an option under a controlled open', () => {
		const onValueChange = vi.fn()

		renderUI(
			<Fieldset disabled>
				<Combobox open aria-label="City" onValueChange={onValueChange}>
					<ComboboxOption value="paris">Paris</ComboboxOption>
				</Combobox>
			</Fieldset>,
		)

		fireEvent.click(screen.getByRole('option', { name: 'Paris' }))

		expect(onValueChange).not.toHaveBeenCalled()
	})

	// The open guard lets a close through, so only the press handlers keep a
	// press from closing the panel.
	it.each([
		['chevron', chevron],
		['frame', (container: HTMLElement) => getSlot(container, 'control-frame')],
	])('ignores a press on the %s under a controlled open', (_, target) => {
		const onOpenChange = vi.fn()

		const { container } = renderUI(
			<Fieldset disabled>
				<Combobox open aria-label="City" onOpenChange={onOpenChange}>
					<ComboboxOption value="paris">Paris</ComboboxOption>
				</Combobox>
			</Fieldset>,
		)

		fireEvent.mouseDown(target(container))

		expect(onOpenChange).not.toHaveBeenCalled()
	})
})

// A registered source and an option outside it are not supported together. A
// plain-object source takes the place of the one that `VirtualOptions`
// registers, so no virtualizer runs (CONVENTIONS §10.3).
describe('Combobox with a registered source', () => {
	/** Registers `source` through the context, as `VirtualOptions` does. */
	function RegisterSource({ source }: { source: VirtualItemSource }) {
		const registry = use(VirtualItemSourceContext)

		useEffect(() => registry?.register(source), [registry, source])

		return null
	}

	const source: VirtualItemSource = {
		count: 2,
		getKey: (index) => `fruit-${index}`,
		scrollToIndex: () => {},
	}

	/** An open combobox whose two rows are the items of `source`, then `extra`. */
	function renderSource(extra?: ReactNode) {
		return renderUI(
			<Combobox<string> open aria-label="Fruit">
				<RegisterSource source={source} />
				<ComboboxOption id="fruit-0" value="apple">
					Apple
				</ComboboxOption>
				<ComboboxOption id="fruit-1" value="pear">
					Pear
				</ComboboxOption>
				{extra}
			</Combobox>,
		)
	}

	// The arrow keys move through the items by index, so they do not reach a
	// create row after them.
	it('warns when a create row mounts outside the items of the source', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const user = setupUser()

		renderSource(<ComboboxCreateOption />)

		await user.type(screen.getByRole('combobox'), 'kiwi')

		await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3))

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('outside the `items`'))
	})

	// Stands in for a windowed `VirtualOptions`: it registers a source of `count`
	// items and renders only the first two rows. A change of `count` alone thus
	// changes no row in the DOM, and only the registration tells of it.
	function WindowStandIn({ count }: { count: number }) {
		const registry = use(VirtualItemSourceContext)

		const windowSource = useMemo<VirtualItemSource>(
			() => ({ count, getKey: (index) => `row-${index}`, scrollToIndex: () => {} }),
			[count],
		)

		useEffect(() => registry?.register(windowSource), [registry, windowSource])

		return [0, 1].map((index) => (
			<ComboboxOption key={index} id={`row-${index}`} value={`v${index}`}>
				{`Row ${index}`}
			</ComboboxOption>
		))
	}

	it('seeds the top match when a registration drops the row of a moved highlight', async () => {
		const rows = (count: number) => (
			<Combobox<string> open aria-label="Rows">
				<WindowStandIn count={count} />
			</Combobox>
		)

		const { rerender } = renderUI(rows(5))

		const input = screen.getByRole('combobox')

		const user = setupUser()

		await user.type(input, 'r')

		await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')

		expect(input).toHaveAttribute('aria-activedescendant', 'row-3')

		rerender(rows(2))

		await waitFor(() => expect(input).toHaveAttribute('aria-activedescendant', 'row-0'))
	})

	it('does not warn while each option is an item of the source', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderSource()

		expect(screen.getAllByRole('option')).toHaveLength(2)

		expect(warn).not.toHaveBeenCalled()
	})
})

describe('ComboboxOption outside a Combobox', () => {
	// The host context is required. An orphan option must fail at render with
	// a message that names the missing host, not at the first click.
	it('throws a message that names the missing host', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		expect(() => renderUI(<ComboboxOption value="apple">Apple</ComboboxOption>)).toThrow(
			'ComboboxOption must be used within <Combobox>',
		)
	})
})

describe('Combobox required in a locale', () => {
	it('gives the native message of typed text with no selection in a locale', async () => {
		const { container } = renderUI(
			<LocaleProvider locale="es-ES">
				<form>
					<Combobox required aria-label="Ciudad">
						<ComboboxOption value="a">A</ComboboxOption>
					</Combobox>
				</form>
			</LocaleProvider>,
		)

		const input = getSlot<HTMLInputElement>(container, 'combobox-input')

		await setupUser().type(input, 'Ber')

		expect(input.validationMessage).toBe('Select an option from the list.')
	})
})

describe('Combobox ref', () => {
	it('gives the ref the input', () => {
		const ref = createRef<HTMLInputElement>()

		const { container } = renderUI(
			<Combobox ref={ref} aria-label="Fruit">
				<div>Option</div>
			</Combobox>,
		)

		expect(ref.current).toBe(bySlot(container, 'combobox-input'))

		expect(ref.current).toBeInstanceOf(HTMLInputElement)
	})
})

describe('ComboboxText and ComboboxDescription', () => {
	// Both are static, so a server module renders them with no Combobox around them.
	it('render their slots in the server markup', () => {
		const markup = serverMarkup(
			<ComboboxText>
				<ComboboxDescription>Unlimited projects</ComboboxDescription>
			</ComboboxText>,
		)

		expect(getSlot(markup, 'combobox-text')).toContainElement(
			getSlot(markup, 'combobox-description'),
		)
	})
})

// Focus mode does not read the frame around the field, so plain text in an
// affix describes the input, as on an Input.
describe('Combobox affix text', () => {
	it('describes the input by the text of each affix, in the order that they show', () => {
		const { container } = renderUI(
			<>
				<Combobox aria-label="Host" prefix="https://" suffix=".example.com" aria-describedby="hint">
					<div>Option</div>
				</Combobox>
				<p id="hint">Letters only</p>
			</>,
		)

		expect(bySlot(container, 'combobox-input')).toHaveAccessibleDescription(
			'https:// .example.com Letters only',
		)
	})

	it('does not describe the input by an element affix', () => {
		const { container } = renderUI(
			<Combobox aria-label="Host" prefix={<b>https://</b>}>
				<div>Option</div>
			</Combobox>,
		)

		expect(bySlot(container, 'combobox-input')).not.toHaveAttribute('aria-describedby')
	})

	it('marks the affix text disabled for AT while the combobox is disabled', () => {
		renderUI(
			<Combobox aria-label="Host" prefix="https://" suffix=".example.com" disabled>
				<div>Option</div>
			</Combobox>,
		)

		expect(screen.getByText('https://')).toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByText('.example.com')).toHaveAttribute('aria-disabled', 'true')
	})

	it('keeps a number suffix in the accessibility tree', () => {
		const { container } = renderUI(
			<Combobox aria-label="Count" suffix={0}>
				<div>Option</div>
			</Combobox>,
		)

		expect(getSlot(container, 'suffix')).not.toHaveAttribute('aria-hidden')
	})
})

// A blur of the window, as at a change of the browser tab, leaves the input as
// the active element. `fireEvent.blur` does the same.
describe('Combobox and the focus of the window', () => {
	async function openFruit() {
		const user = setupUser()

		renderUI(
			<>
				<Combobox<string> aria-label="Fruit" displayValue={(value) => value}>
					<ComboboxOption value="apple">
						<ComboboxLabel>Apple</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
				<button type="button">Other</button>
			</>,
		)

		const input = screen.getByRole('combobox', { name: 'Fruit' })

		await user.click(input)

		return { input, user }
	}

	it('keeps the query and the menu when the window loses the focus', async () => {
		const { input, user } = await openFruit()

		await user.type(input, 'ap')

		fireEvent.blur(input)

		expect(input).toHaveFocus()

		expect(input).toHaveValue('ap')

		expect(input).toBeExpanded()
	})

	it('keeps a closed menu closed when the window gets the focus back, and opens on the next focus', async () => {
		const { input, user } = await openFruit()

		await user.keyboard('{Escape}')

		fireEvent.blur(input)

		fireEvent.focus(input)

		expect(input).toBeCollapsed()

		act(() => input.blur())

		act(() => input.focus())

		await waitFor(() => expect(input).toBeExpanded())
	})

	it('opens on the next focus when the input lost the focus after the window did', async () => {
		const { input, user } = await openFruit()

		await user.keyboard('{Escape}')

		fireEvent.blur(input)

		act(() => input.blur())

		act(() => input.focus())

		await waitFor(() => expect(input).toBeExpanded())
	})

	it('opens on a focus from another element that the page focused while the window had no focus', async () => {
		const { input, user } = await openFruit()

		await user.keyboard('{Escape}')

		fireEvent.blur(input)

		// A window with no focus fires no event for a move of the focus, so the input
		// gets no blur when the page focuses the button. The next event is the focus
		// that goes from the button to the input.
		fireEvent.focus(input, { relatedTarget: screen.getByRole('button', { name: 'Other' }) })

		await waitFor(() => expect(input).toBeExpanded())
	})
})
