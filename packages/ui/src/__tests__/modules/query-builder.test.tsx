import { act } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Field, Label } from '../../components/fieldset'
import type { JsonValue } from '../../components/json-tree'
import { Form, FormReset } from '../../modules/form'
import type { QueryField, QueryGroup } from '../../modules/query'
import { QueryBuilder, createGroup, createRule } from '../../modules/query'
import { findBuiltInOperator } from '../../modules/query/engine/query-operators'
import { QueryBuilderRuleValue } from '../../modules/query/query-builder'
import { ControlScope } from '../../primitives/control/context'
import { PortalContext } from '../../primitives/portal/context'
import { createFixedStore } from '../../utilities/emitter'
import {
	allBySlot,
	bySlot,
	fireEvent,
	getSlot,
	present,
	renderUI,
	screen,
	within,
} from '../helpers'
import { FieldProbe } from '../helpers/field-probe'

// The built-in range operator, which the rule passes to the value input.
const BETWEEN = findBuiltInOperator('between')

const IN = findBuiltInOperator('in')

const fields: QueryField[] = [
	{ name: 'name', label: 'Name', type: 'text' },
	{ name: 'age', label: 'Age', type: 'number' },
]

// "Add rule"/"Add group" live behind a per-group "Add" menu trigger. Opening it
// mounts the items (portaled) as `role="menuitem"`. Scope the trigger lookup to
// a specific group with `within(...)`; the items themselves portal to the body,
// so query them from `screen`.
const openAddMenu = (scope: { getByRole: typeof screen.getByRole } = screen) =>
	fireEvent.click(scope.getByRole('button', { name: 'Add' }))

const addRuleItem = () => screen.getByRole('menuitem', { name: 'Add rule' })

const addGroupItem = () => screen.getByRole('menuitem', { name: 'Add group' })

describe('QueryBuilder', () => {
	it('renders the root query group', () => {
		const { container } = renderUI(<QueryBuilder fields={fields} />)

		const group = bySlot(container, 'query-group')

		expect(group).toBeInTheDocument()

		expect(group).toHaveAttribute('data-combinator', 'and')
	})

	it('passes the native props of its fieldset through, with the ref', () => {
		const ref = createRef<HTMLFieldSetElement>()

		renderUI(
			<QueryBuilder
				fields={fields}
				id="filters"
				aria-label="Order filters"
				data-testid="qb"
				ref={ref}
			/>,
		)

		const root = screen.getByRole('group', { name: 'Order filters' })

		expect(root).toHaveAttribute('id', 'filters')

		expect(root).toHaveAttribute('data-slot', 'query-builder')

		expect(ref.current).toBe(root)
	})

	it('renders rules from a provided defaultValue', () => {
		const defaultValue = createGroup('and', [createRule(fields[0]), createRule(fields[1])])

		const { container } = renderUI(<QueryBuilder fields={fields} defaultValue={defaultValue} />)

		expect(container.querySelectorAll('[data-slot="query-rule"]')).toHaveLength(2)
	})

	it('shows the empty-state alert when no rules are present', () => {
		const { container } = renderUI(<QueryBuilder fields={fields} />)

		expect(container.querySelectorAll('[data-slot="query-rule"]')).toHaveLength(0)

		expect(screen.getByText('No rules added')).toBeInTheDocument()
	})

	it('disables the controls when disabled is set', () => {
		renderUI(<QueryBuilder fields={fields} disabled />)

		// The "Add" trigger gates access to the rule/group actions, so disabling
		// the builder disables it.
		expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
	})

	it('renders a remove button on each rule that removes the rule when clicked', () => {
		const onChange = vi.fn()

		const initialRule = createRule(fields[0])

		const tree = createGroup('and', [initialRule])

		renderUI(<QueryBuilder fields={fields} value={tree} onValueChange={onChange} />)

		const removeButton = screen.getByRole('button', { name: 'Remove rule' })

		fireEvent.click(removeButton)

		expect(onChange).toHaveBeenCalled()

		const next = onChange.mock.calls.at(-1)?.[0]

		expect(next.children).toHaveLength(0)
	})

	it('hides a sole rule’s remove button under requireRule, keeping it past one', () => {
		const tree = createGroup('and', [createRule(fields[0])])

		const { rerender } = renderUI(<QueryBuilder fields={fields} value={tree} requireRule />)

		// One rule: removing it would empty the query, so the control is hidden.
		expect(screen.queryByRole('button', { name: 'Remove rule' })).not.toBeInTheDocument()

		const two = createGroup('and', [createRule(fields[0]), createRule(fields[0])])

		rerender(<QueryBuilder fields={fields} value={two} requireRule />)

		// Two rules: each is removable again.
		expect(screen.getAllByRole('button', { name: 'Remove rule' })).toHaveLength(2)
	})

	it('hides a sole group’s remove button under requireRule, keeping it beside a rule', () => {
		const nested = createGroup('and', [createRule(fields[0])])

		const { rerender } = renderUI(
			<QueryBuilder fields={fields} value={createGroup('and', [nested])} requireRule />,
		)

		// The group is the root's sole child: removing it would empty the query.
		expect(screen.queryByRole('button', { name: 'Remove group' })).not.toBeInTheDocument()

		rerender(
			<QueryBuilder
				fields={fields}
				value={createGroup('and', [createRule(fields[0]), nested])}
				requireRule
			/>,
		)

		// A rule beside it keeps the query non-empty, so the group is removable.
		expect(screen.getByRole('button', { name: 'Remove group' })).toBeInTheDocument()
	})

	it('disables the remove rule button when QueryBuilder is disabled', () => {
		const initialRule = createRule(fields[0])

		const tree = createGroup('and', [initialRule])

		renderUI(<QueryBuilder fields={fields} value={tree} disabled />)

		expect(screen.getByRole('button', { name: 'Remove rule' })).toBeDisabled()
	})

	// The native fieldset disables each part, but a part stamps its own
	// `data-disabled` and `disabled` only from its prop (CONVENTIONS §3.11).
	it('marks each part of each rule disabled when QueryBuilder is disabled', () => {
		const kinds: QueryField[] = [
			...fields,
			{ name: 'status', label: 'Status', type: 'select', options: [{ value: 'a', label: 'A' }] },
			{ name: 'start', label: 'Start', type: 'date' },
		]

		const age = kinds[1] as QueryField

		const tree = createGroup('and', [
			...kinds.map((field) => createRule(field)),
			{ ...createRule(age), operator: 'between', value: ['', ''] },
		])

		const { container } = renderUI(<QueryBuilder fields={kinds} value={tree} disabled />)

		const triggers = container.querySelectorAll(
			'[data-slot="listbox-button"], [data-slot="datepicker-button"]',
		)

		// A field and an operator Select for each rule, the status value Select,
		// and the start DatePicker.
		expect(triggers).toHaveLength(2 * 5 + 2)

		for (const trigger of triggers) expect(trigger).toHaveAttribute('data-disabled')

		const inputs = container.querySelectorAll('input:not([type="hidden"])')

		// The name text, the age number, and the two bounds of the age range.
		expect(inputs.length).toBeGreaterThanOrEqual(4)

		for (const input of inputs) expect(input).toHaveAttribute('disabled')

		const tabs = screen.getAllByRole('radio')

		// An AND and an OR radio before each child after the first.
		expect(tabs).toHaveLength(2 * 4)

		for (const tab of tabs) expect(tab).toHaveAttribute('disabled')
	})

	// Field- and operator-selector interaction tests are omitted pending a rewrite
	// that drives selectors through a unit-level seam instead of the floating-ui mock.

	it('names the field and operator selectors', () => {
		const tree = createGroup('and', [createRule(fields[0])])

		const { container } = renderUI(<QueryBuilder fields={fields} value={tree} />)

		const labels = Array.from(
			container.querySelectorAll('[data-slot="listbox-button"]'),
			(button) => button.getAttribute('aria-label'),
		)

		expect(labels).toContain('Field')

		expect(labels).toContain('Operator')
	})

	it('hides the field selector when fieldSelector is false', () => {
		const tree = createGroup('and', [createRule(fields[0])])

		const { container } = renderUI(
			<QueryBuilder fields={fields} value={tree} fieldSelector={false} />,
		)

		const labels = Array.from(
			container.querySelectorAll('[data-slot="listbox-button"]'),
			(button) => button.getAttribute('aria-label'),
		)

		expect(labels).not.toContain('Field')

		expect(labels).toContain('Operator')
	})

	it('shows an "Add rule" button in place of the Add menu when allowGroups is false', () => {
		const onChange = vi.fn()

		renderUI(<QueryBuilder fields={fields} allowGroups={false} onValueChange={onChange} />)

		// A menu with one item adds a step, so no menu shows.
		expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()

		const addRule = screen.getByRole('button', { name: 'Add rule' })

		// The button leads with the plus icon that the menu item had.
		const html = addRule.innerHTML

		expect(html).toContain('lucide-plus')

		expect(html.indexOf('lucide-plus')).toBeLessThan(html.indexOf('Add rule'))

		fireEvent.click(addRule)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		expect((onChange.mock.calls.at(-1)?.[0] as QueryGroup | undefined)?.children).toMatchObject([
			{ type: 'rule' },
		])
	})

	it('writes the edited text value back into the rule', () => {
		const onChange = vi.fn()

		const tree = createGroup('and', [createRule(fields[0])])

		const { container } = renderUI(
			<QueryBuilder fields={fields} defaultValue={tree} onValueChange={onChange} />,
		)

		const input = present<HTMLInputElement>(
			container.querySelector('input[type="text"]'),
			'input[type="text"]',
		)

		fireEvent.change(input, { target: { value: 'Ada' } })

		const next = onChange.mock.calls.at(-1)?.[0] as QueryGroup

		expect(next.children[0]).toMatchObject({ type: 'rule', value: 'Ada' })
	})

	it('coerces number rule values and clears them to an empty string', () => {
		const onChange = vi.fn()

		const tree = createGroup('and', [createRule(fields[1])])

		const { container } = renderUI(
			<QueryBuilder fields={fields} defaultValue={tree} onValueChange={onChange} />,
		)

		const input = present<HTMLInputElement>(
			container.querySelector('input[type="number"]'),
			'input[type="number"]',
		)

		fireEvent.change(input, { target: { value: '42' } })

		expect((onChange.mock.calls.at(-1)?.[0] as QueryGroup | undefined)?.children[0]).toMatchObject({
			value: 42,
		})

		fireEvent.change(input, { target: { value: '' } })

		expect((onChange.mock.calls.at(-1)?.[0] as QueryGroup | undefined)?.children[0]).toMatchObject({
			value: '',
		})
	})

	it('renders a Select for select-typed rule fields', () => {
		const selectField: QueryField = {
			name: 'status',
			label: 'Status',
			type: 'select',
			options: [
				{ value: 'open', label: 'Open' },
				{ value: 'closed', label: 'Closed' },
			],
		}

		const rule = createRule(selectField)

		const tree = createGroup('and', [rule])

		const { container } = renderUI(<QueryBuilder fields={[selectField]} value={tree} />)

		// Field selector + operator selector + value selector: 3 listbox buttons total.
		expect(container.querySelectorAll('[data-slot="listbox-button"]')).toHaveLength(3)
	})

	it('omits the value control when the selected operator has noValue=true', () => {
		const textField: QueryField = { name: 'name', label: 'Name', type: 'text' }

		const rule = {
			...createRule(textField),
			operator: 'isEmpty',
		}

		const tree = createGroup('and', [rule])

		const { container } = renderUI(<QueryBuilder fields={[textField]} value={tree} />)

		// Only the two selects (field, operator) are present; no value input.
		expect(container.querySelector('input[type="text"]')).not.toBeInTheDocument()

		expect(container.querySelectorAll('[data-slot="listbox-button"]')).toHaveLength(2)

		// The operator's fixed value stands in for the omitted input, so the rule
		// still reads "Name is Empty".
		expect(screen.getByText('Empty')).toBeInTheDocument()
	})

	it('renders no value text for a noValue operator naming no value label', () => {
		const booleanField: QueryField = { name: 'verified', label: 'Verified', type: 'boolean' }

		// `isTrue` carries its whole meaning in the operator label; there is no
		// fixed value to show beside it.
		const tree = createGroup('and', [createRule(booleanField)])

		const { container } = renderUI(<QueryBuilder fields={[booleanField]} value={tree} />)

		// The field and operator selects carry the whole row; nothing stands in the
		// value column. (The selects capitalize their displayed label.)
		expect(bySlot(container, 'query-rule')).toHaveTextContent('VerifiedIs true')
	})
})

describe('QueryBuilderGroup', () => {
	it('adds a rule to the root group when "Add rule" is clicked', () => {
		const onChange = vi.fn()

		renderUI(<QueryBuilder fields={fields} onValueChange={onChange} />)

		openAddMenu()

		fireEvent.click(addRuleItem())

		const next = onChange.mock.calls.at(-1)?.[0]

		expect(next.children).toHaveLength(1)

		expect(next.children[0].type).toBe('rule')
	})

	it('adds a nested group when "Add group" is clicked on the root', () => {
		const onChange = vi.fn()

		renderUI(<QueryBuilder fields={fields} onValueChange={onChange} />)

		openAddMenu()

		fireEvent.click(addGroupItem())

		const next = onChange.mock.calls.at(-1)?.[0]

		expect(next.children).toHaveLength(1)

		expect(next.children[0].type).toBe('group')
	})

	it('shows "Add group" but no "Remove group" at the root', () => {
		renderUI(<QueryBuilder fields={fields} />)

		openAddMenu()

		// Root renders "Add group" but never "Remove group".
		expect(addGroupItem()).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Remove group' })).not.toBeInTheDocument()
	})

	it('switches the child combinator when an AND/OR segment is clicked', () => {
		const onChange = vi.fn()

		const tree = createGroup('and', [createRule(fields[0]), createRule(fields[0])])

		renderUI(<QueryBuilder fields={fields} value={tree} onValueChange={onChange} />)

		// Click the OR option on the segment between the two rules.
		fireEvent.click(screen.getByRole('radio', { name: 'OR' }))

		const next = onChange.mock.calls.at(-1)?.[0]

		expect(next.children[1].combinator).toBe('or')
	})

	it('locks the AND/OR segment in a locked scope, and keeps its focus', () => {
		const onChange = vi.fn()

		const tree = createGroup('and', [createRule(fields[0]), createRule(fields[0])])

		renderUI(
			<ControlScope locked>
				<QueryBuilder fields={fields} value={tree} onValueChange={onChange} />
			</ControlScope>,
		)

		const or = screen.getByRole('radio', { name: 'OR' })

		expect(or).toHaveAttribute('aria-disabled', 'true')

		expect(or).not.toBeDisabled()

		fireEvent.click(or)

		expect(onChange).not.toHaveBeenCalled()
	})

	describe.each([
		{
			lock: 'readOnly',
			render: (node: ReactElement) => node,
			props: { readOnly: true },
		},
		{
			lock: 'a locked scope',
			render: (node: ReactElement) => <ControlScope locked>{node}</ControlScope>,
			props: {},
		},
	])('under $lock', ({ render, props }) => {
		const lockedTree = () =>
			createGroup('and', [
				createRule(fields[0]),
				createGroup('and', [createRule(fields[1]), createRule(fields[1])]),
			])

		it('keeps the Add menu, the remove buttons, and each grip inert and in the tab order', () => {
			const onChange = vi.fn()

			renderUI(
				render(
					<QueryBuilder
						fields={fields}
						value={lockedTree()}
						onValueChange={onChange}
						reorder
						{...props}
					/>,
				),
			)

			const inert = [
				...screen.getAllByRole('button', { name: 'Add' }),
				...screen.getAllByRole('button', { name: 'Remove rule' }),
				...screen.getAllByRole('button', { name: /^Move / }),
			]

			expect(inert.length).toBeGreaterThan(4)

			for (const button of inert) {
				expect(button).toHaveAttribute('aria-disabled', 'true')

				expect(button).not.toBeDisabled()
			}

			for (const add of screen.getAllByRole('button', { name: 'Add' })) fireEvent.click(add)

			expect(screen.queryByRole('menu')).toBeNull()

			for (const remove of screen.getAllByRole('button', { name: 'Remove rule' }))
				fireEvent.click(remove)

			const [grip] = screen.getAllByRole('button', { name: /^Move / })

			fireEvent.keyDown(grip as HTMLElement, { key: ' ' })

			fireEvent.keyDown(grip as HTMLElement, { key: 'ArrowDown' })

			expect(onChange).not.toHaveBeenCalled()
		})

		it('shows each field as read-only', () => {
			renderUI(render(<QueryBuilder fields={fields} value={lockedTree()} {...props} />))

			expect(screen.getByRole('textbox', { name: 'Name value' })).toHaveAttribute('readonly')
		})
	})

	it('does not unlock a locked scope around it', () => {
		const onChange = vi.fn()

		renderUI(
			<ControlScope locked>
				<QueryBuilder
					fields={fields}
					value={createGroup('and', [createRule(fields[0])])}
					onValueChange={onChange}
					readOnly={false}
				/>
			</ControlScope>,
		)

		expect(screen.getByRole('button', { name: 'Remove rule' })).toHaveAttribute(
			'aria-disabled',
			'true',
		)
	})

	it('renders a nested group with its own remove control', () => {
		const inner = createGroup('and', [createRule(fields[0])])

		const tree = createGroup('and', [inner])

		renderUI(<QueryBuilder fields={fields} value={tree} />)

		expect(screen.getByRole('button', { name: 'Remove group' })).toBeInTheDocument()
	})

	it('describes each nested group by the summary of its subtree', () => {
		const tree = createGroup('and', [
			createGroup('and', [{ ...createRule(fields[0]), value: 'Ada' }]),
			createGroup('and', [{ ...createRule(fields[1]), operator: 'gt', value: 30 }]),
		])

		renderUI(<QueryBuilder fields={fields} value={tree} />)

		const [first, second] = screen.getAllByRole('group', { name: 'Condition group' })

		expect(first).toHaveAccessibleDescription('Name equals Ada')

		expect(second).toHaveAccessibleDescription('Age > 30')
	})

	it('gives no description to a nested group with an empty summary', () => {
		const tree = createGroup('and', [createGroup('and')])

		renderUI(<QueryBuilder fields={fields} value={tree} />)

		expect(screen.getByRole('group', { name: 'Condition group' })).not.toHaveAttribute(
			'aria-describedby',
		)
	})

	it('adds a sub-group from a nested group (arbitrary depth)', () => {
		const onChange = vi.fn()

		const inner = createGroup('and', [createRule(fields[0])])

		const tree = createGroup('and', [inner])

		const { container } = renderUI(
			<QueryBuilder fields={fields} value={tree} onValueChange={onChange} />,
		)

		const groups = container.querySelectorAll<HTMLElement>('[data-slot="query-group"]')

		// Root plus the one nested group; each group renders its own "Add" menu.
		expect(groups).toHaveLength(2)

		const nested = present(groups[1], 'a nested query-group')

		// Open only the nested group's menu, so its "Add group" item is the sole
		// one mounted and the body-portaled lookup is unambiguous.
		openAddMenu(within(nested))

		fireEvent.click(addGroupItem())

		const next = onChange.mock.calls.at(-1)?.[0]

		// The inner group gained a child group → depth-2 nesting.
		expect(next.children[0].children.at(-1).type).toBe('group')
	})
})

describe('QueryBuilderRuleValue', () => {
	const AGE: QueryField = { name: 'age', label: 'Age', type: 'number' }

	const AGE_SPAN: QueryField = { ...AGE, span: [18, 65] }

	const START: QueryField = { name: 'start', label: 'Start', type: 'date' }

	it('renders a text Input for text fields and emits string changes', () => {
		const field: QueryField = { name: 'name', label: 'Name', type: 'text' }

		const onChange = vi.fn()

		const { container } = renderUI(
			<QueryBuilderRuleValue field={field} value="hi" onValueChange={onChange} />,
		)

		const input = present<HTMLInputElement>(container.querySelector('input'), 'input')

		expect(input).toHaveAttribute('type', 'text')

		expect(input).toHaveAttribute('aria-label', 'Name value')

		expect(input.value).toBe('hi')

		fireEvent.change(input, { target: { value: 'bye' } })

		expect(onChange).toHaveBeenCalledWith('bye')
	})

	it('renders a number Input and emits numeric changes', () => {
		const onChange = vi.fn()

		const { container } = renderUI(
			<QueryBuilderRuleValue field={AGE} value={10} onValueChange={onChange} />,
		)

		const input = present<HTMLInputElement>(container.querySelector('input'), 'input')

		expect(input).toHaveAttribute('type', 'number')

		expect(input.value).toBe('10')

		fireEvent.change(input, { target: { value: '42' } })

		expect(onChange).toHaveBeenCalledWith(42)
	})

	it('keeps each member of a number set a number, also past the safe integers', () => {
		const onChange = vi.fn()

		renderUI(
			<QueryBuilderRuleValue
				field={AGE}
				value={[2 ** 60]}
				operator={IN}
				onValueChange={onChange}
			/>,
		)

		const input = screen.getByRole('textbox', { name: 'Age value' })

		const add = (text: string) => {
			fireEvent.change(input, { target: { value: text } })

			fireEvent.keyDown(input, { key: 'Enter' })
		}

		add('90071992547409931')

		expect(onChange).not.toHaveBeenCalled()

		add('$1.50')

		expect(onChange).toHaveBeenLastCalledWith([2 ** 60, 1.5])

		// Zero is a number, not a blank.
		add('0')

		expect(onChange).toHaveBeenLastCalledWith([2 ** 60, 0])

		add(String(2 ** 70))

		expect(onChange).toHaveBeenLastCalledWith([2 ** 60, 2 ** 70])
	})

	it('renders empty number input when value is null', () => {
		const { container } = renderUI(
			<QueryBuilderRuleValue field={AGE} value={null} onValueChange={() => {}} />,
		)

		const input = present<HTMLInputElement>(container.querySelector('input'), 'input')

		expect(input.value).toBe('')
	})

	it('renders a NumberInput pair for a range and emits an updated bound tuple', () => {
		const onChange = vi.fn()

		renderUI(
			<QueryBuilderRuleValue
				field={AGE}
				value={[5, '']}
				operator={BETWEEN}
				onValueChange={onChange}
			/>,
		)

		const min = screen.getByRole('spinbutton', { name: 'Age minimum' }) as HTMLInputElement

		const max = screen.getByRole('spinbutton', { name: 'Age maximum' }) as HTMLInputElement

		expect(min.value).toBe('5')

		expect(max.value).toBe('')

		fireEvent.change(max, { target: { value: '10' } })

		expect(onChange).toHaveBeenCalledWith([5, 10])
	})

	it('clears a range bound back to an empty string', () => {
		const onChange = vi.fn()

		renderUI(
			<QueryBuilderRuleValue
				field={AGE}
				value={[5, 10]}
				operator={BETWEEN}
				onValueChange={onChange}
			/>,
		)

		const min = screen.getByRole('spinbutton', { name: 'Age minimum' }) as HTMLInputElement

		fireEvent.change(min, { target: { value: '' } })

		expect(onChange).toHaveBeenCalledWith(['', 10])
	})

	it('shows the field span as the range placeholders, and clamps each bound to it', () => {
		renderUI(
			<QueryBuilderRuleValue
				field={AGE_SPAN}
				value={['', '']}
				operator={BETWEEN}
				onValueChange={vi.fn()}
			/>,
		)

		const min = screen.getByRole('spinbutton', { name: 'Age minimum' })

		const max = screen.getByRole('spinbutton', { name: 'Age maximum' })

		expect(min).toHaveAttribute('placeholder', '18')

		expect(max).toHaveAttribute('placeholder', '65')

		expect(min).toHaveAttribute('min', '18')

		expect(min).toHaveAttribute('max', '65')

		expect(max).toHaveAttribute('min', '18')

		expect(max).toHaveAttribute('max', '65')
	})

	it('clamps each range bound to the other, so the pair cannot invert', () => {
		const onChange = vi.fn()

		// NumberInput clamps its controlled value on blur, so the harness holds the
		// tuple the way a builder does.
		function Harness() {
			const [value, setValue] = useState<JsonValue | undefined>([30, 40])

			return (
				<QueryBuilderRuleValue
					field={AGE_SPAN}
					value={value}
					operator={BETWEEN}
					onValueChange={(next) => {
						onChange(next)

						setValue(next)
					}}
				/>
			)
		}

		renderUI(<Harness />)

		const min = screen.getByRole('spinbutton', { name: 'Age minimum' })

		const max = screen.getByRole('spinbutton', { name: 'Age maximum' })

		expect(min).toHaveAttribute('max', '40')

		expect(max).toHaveAttribute('min', '30')

		// A bound typed past the other clamps to it on blur.
		fireEvent.change(min, { target: { value: '50' } })

		fireEvent.blur(min)

		expect(onChange).toHaveBeenLastCalledWith([40, 40])
	})

	it('keeps each input’s min at or below its max when a saved bound sits past the span', () => {
		renderUI(
			<QueryBuilderRuleValue
				field={AGE_SPAN}
				value={[80, '']}
				operator={BETWEEN}
				onValueChange={vi.fn()}
			/>,
		)

		const min = screen.getByRole('spinbutton', { name: 'Age minimum' }) as HTMLInputElement

		const max = screen.getByRole('spinbutton', { name: 'Age maximum' })

		// The saved bound is not edited, so it keeps its value.
		expect(min.value).toBe('80')

		expect(max).toHaveAttribute('min', '65')

		expect(max).toHaveAttribute('max', '65')
	})

	it('keeps the plain placeholders and clamps only bound to bound with no span', () => {
		renderUI(
			<QueryBuilderRuleValue
				field={AGE}
				value={[5, '']}
				operator={BETWEEN}
				onValueChange={vi.fn()}
			/>,
		)

		const min = screen.getByRole('spinbutton', { name: 'Age minimum' })

		const max = screen.getByRole('spinbutton', { name: 'Age maximum' })

		expect(min).toHaveAttribute('placeholder', 'Min')

		expect(min).not.toHaveAttribute('max')

		expect(max).toHaveAttribute('placeholder', 'Max')

		expect(max).toHaveAttribute('min', '5')
	})

	it('names the date picker by the rule field label', () => {
		renderUI(<QueryBuilderRuleValue field={START} value="2024-03-05" onValueChange={() => {}} />)

		// The select/number/text branches name their controls "<label> value";
		// the date branch threads the same name through DatePicker's aria-label.
		expect(screen.getByRole('combobox', { name: 'Start value' })).toBeInTheDocument()
	})

	// Regression: the bare `Date(year, month, day)` constructor maps years 0–99
	// to 1900–1999. A stored `0001-01-01` reached the DatePicker as 1901.
	it('parses an ISO date below year 100 without mapping it to 19xx', () => {
		renderUI(<QueryBuilderRuleValue field={START} value="0001-01-01" onValueChange={() => {}} />)

		const yearOne = new Date(2000, 0, 1)

		yearOne.setFullYear(1)

		const trigger = screen.getByRole('combobox', { name: 'Start value' })

		// The trigger repeats the date in its truncation tooltip, so assert
		// containment rather than the full text.
		expect(trigger.textContent).toContain(yearOne.toLocaleDateString())

		expect(trigger.textContent).not.toContain('1901')
	})

	it('falls back to a text input for unknown field types', () => {
		const field: QueryField = { name: 'x', label: 'X', type: 'boolean' }

		const { container } = renderUI(
			<QueryBuilderRuleValue field={field} value={undefined} onValueChange={() => {}} />,
		)

		const input = present<HTMLInputElement>(container.querySelector('input'), 'input')

		expect(input).toHaveAttribute('type', 'text')

		expect(input.value).toBe('')
	})
})

// Removing a rule unmounts its remove button; without focus management that
// drops focus to <body> (WCAG 2.4.3). Focus follows the APG list pattern:
// previous sibling, else next, else the group's "Add" menu trigger.
describe('QueryBuilder removal focus', () => {
	const removeButtons = () => screen.getAllByRole('button', { name: 'Remove rule' })

	it('moves focus to the previous rule after removing a middle/last rule', () => {
		const tree = createGroup('and', [createRule(fields[0]), createRule(fields[1])])

		renderUI(<QueryBuilder fields={fields} defaultValue={tree} />)

		const [first, second] = removeButtons()

		fireEvent.click(second as HTMLElement)

		expect(removeButtons()).toHaveLength(1)

		expect(document.activeElement).toBe(first)
	})

	it('moves focus to the next rule after removing the first rule', () => {
		const tree = createGroup('and', [createRule(fields[0]), createRule(fields[1])])

		renderUI(<QueryBuilder fields={fields} defaultValue={tree} />)

		const [first, second] = removeButtons()

		fireEvent.click(first as HTMLElement)

		expect(removeButtons()).toHaveLength(1)

		expect(document.activeElement).toBe(second)
	})

	it("moves focus to the group's Add menu trigger after removing the only rule", () => {
		const tree = createGroup('and', [createRule(fields[0])])

		renderUI(<QueryBuilder fields={fields} defaultValue={tree} />)

		fireEvent.click(removeButtons()[0] as HTMLElement)

		expect(screen.queryAllByRole('button', { name: 'Remove rule' })).toHaveLength(0)

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add' }))
	})

	it('moves focus to the "Add rule" button after removing the only rule when allowGroups is false', () => {
		const tree = createGroup('and', [createRule(fields[0])])

		renderUI(<QueryBuilder fields={fields} defaultValue={tree} allowGroups={false} />)

		fireEvent.click(removeButtons()[0] as HTMLElement)

		const addRule = screen.getByRole('button', { name: 'Add rule' })

		expect(document.activeElement).toBe(addRule)

		// The key that removed the rule can still be down. Its auto-repeat must not
		// add a rule.
		expect(fireEvent.keyDown(addRule, { key: 'Enter', repeat: true })).toBe(false)

		expect(fireEvent.keyDown(addRule, { key: ' ', repeat: true })).toBe(false)

		expect(fireEvent.keyDown(addRule, { key: 'Enter' })).toBe(true)
	})

	// A removal moves focus to the remove button of a neighbor while the key that
	// removed the node can still be down. Each auto-repeat of that key must not
	// click the button that now has focus.
	it('cancels an auto-repeat of Enter or Space on a rule remove button', () => {
		const tree = createGroup('and', [
			createRule(fields[0]),
			createGroup('and', [createRule(fields[1])]),
		])

		renderUI(<QueryBuilder fields={fields} defaultValue={tree} />)

		const [ruleRemove] = removeButtons()

		expect(fireEvent.keyDown(ruleRemove as HTMLElement, { key: 'Enter', repeat: true })).toBe(false)

		expect(fireEvent.keyDown(ruleRemove as HTMLElement, { key: ' ', repeat: true })).toBe(false)

		// A new press keeps its native click.
		expect(fireEvent.keyDown(ruleRemove as HTMLElement, { key: 'Enter' })).toBe(true)

		expect(removeButtons()).toHaveLength(2)
	})

	it('keeps focus on the remove button when the owner refuses the removal', () => {
		const tree = createGroup('and', [createRule(fields[0]), createRule(fields[1])])

		renderUI(<QueryBuilder fields={fields} value={tree} onValueChange={() => {}} />)

		const [, second] = removeButtons()

		second?.focus()

		fireEvent.click(second as HTMLElement)

		expect(removeButtons()).toHaveLength(2)

		expect(document.activeElement).toBe(second)
	})

	it('moves focus once a late update removes the node', () => {
		const [first, second] = [createRule(fields[0]), createRule(fields[1])]

		const { rerender } = renderUI(
			<QueryBuilder fields={fields} value={createGroup('and', [first, second])} />,
		)

		const [firstRemove, secondRemove] = removeButtons()

		secondRemove?.focus()

		fireEvent.click(secondRemove as HTMLElement)

		expect(document.activeElement).toBe(secondRemove)

		rerender(<QueryBuilder fields={fields} value={createGroup('and', [first])} />)

		expect(document.activeElement).toBe(firstRemove)
	})
})

describe('QueryBuilder add focus', () => {
	const fieldSelects = () => screen.getAllByRole('combobox', { name: 'Field' })

	it('moves focus to the field select of a new rule', () => {
		renderUI(<QueryBuilder fields={fields} defaultValue={createGroup('and', [createRule()])} />)

		openAddMenu()

		fireEvent.click(addRuleItem())

		expect(fieldSelects()).toHaveLength(2)

		expect(document.activeElement).toBe(fieldSelects()[1])
	})

	it('moves focus to the first rule of a new group', () => {
		renderUI(<QueryBuilder fields={fields} />)

		openAddMenu()

		fireEvent.click(addGroupItem())

		const group = screen.getByRole('group', { name: 'Condition group' })

		expect(document.activeElement).toBe(within(group).getByRole('combobox', { name: 'Field' }))
	})

	it('moves focus to the operator select when the field select is hidden', () => {
		renderUI(<QueryBuilder fields={fields} fieldSelector={false} />)

		openAddMenu()

		fireEvent.click(addRuleItem())

		expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Operator' }))
	})

	it('keeps focus on the Add trigger when the owner refuses the add', () => {
		renderUI(<QueryBuilder fields={fields} value={createGroup('and')} onValueChange={() => {}} />)

		const trigger = screen.getByRole('button', { name: 'Add' })

		trigger.focus()

		openAddMenu()

		fireEvent.click(addRuleItem())

		expect(screen.queryAllByRole('combobox', { name: 'Field' })).toHaveLength(0)

		expect(document.activeElement).toBe(trigger)
	})

	it('moves focus once a late update adds the node', () => {
		const onChange = vi.fn()

		const { rerender } = renderUI(
			<QueryBuilder fields={fields} value={createGroup('and')} onValueChange={onChange} />,
		)

		openAddMenu()

		fireEvent.click(addRuleItem())

		const next = onChange.mock.calls.at(-1)?.[0] as QueryGroup

		rerender(<QueryBuilder fields={fields} value={next} onValueChange={onChange} />)

		expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Field' }))
	})
})

// Reorder is opt-in. With `reorder`, each child of a group with two or more
// children carries a grip; the drag itself runs in the browser suite, because
// the jsdom suite mocks Motion and lays nothing out.
describe('QueryBuilder reorder grips', () => {
	const named = (value: string) => ({ ...createRule(fields[0]), operator: 'contains', value })

	const grips = () => screen.queryAllByRole('button', { name: /^Move / })

	it('shows no grip by default', () => {
		renderUI(
			<QueryBuilder fields={fields} defaultValue={createGroup('and', [named('a'), named('b')])} />,
		)

		expect(grips()).toHaveLength(0)
	})

	it('labels a grip for each child by its summary text', () => {
		renderUI(
			<QueryBuilder
				fields={fields}
				defaultValue={createGroup('and', [named('a'), createGroup('or', [named('b')])])}
				reorder
			/>,
		)

		// b is the sole child of its group, and it can leave the group, so it has a
		// grip too.
		expect(grips().map((grip) => grip.getAttribute('aria-label'))).toEqual([
			'Move Name contains a',
			'Move condition group',
			'Move Name contains b',
		])
	})

	it('shows no grip on the sole child of the root, which has no other group to go to', () => {
		renderUI(
			<QueryBuilder fields={fields} defaultValue={createGroup('and', [named('a')])} reorder />,
		)

		expect(grips()).toHaveLength(0)
	})

	it('keeps each combinator outside the node that the grip moves', () => {
		const { container } = renderUI(
			<QueryBuilder
				fields={fields}
				defaultValue={createGroup('and', [named('a'), named('b')])}
				reorder
			/>,
		)

		const nodes = allBySlot(container, 'query-sortable')

		expect(nodes).toHaveLength(2)

		for (const node of nodes) expect(within(node).queryByRole('radiogroup')).toBeNull()

		expect(screen.getByRole('radiogroup', { name: 'Combinator' })).toBeInTheDocument()
	})

	it('disables each grip when the builder is disabled', () => {
		renderUI(
			<QueryBuilder
				fields={fields}
				defaultValue={createGroup('and', [named('a'), named('b')])}
				reorder
				disabled
			/>,
		)

		for (const grip of grips()) expect(grip).toBeDisabled()
	})
})

describe('QueryBuilder form binding', () => {
	const textInput = (container: HTMLElement) =>
		present<HTMLInputElement>(container.querySelector('input[type="text"]'), 'input[type="text"]')

	const seed = () =>
		createGroup('and', [
			{ id: 'r1', type: 'rule', field: 'name', operator: 'contains', value: 'Ada' },
		])

	// A fieldset takes no `<label for>`, so the Label names the group by its id.
	it('takes the name of the Label of a Field, and an explicit name wins', () => {
		const { rerender } = renderUI(
			<Field>
				<Label as="span">Filters</Label>
				<QueryBuilder fields={fields} />
			</Field>,
		)

		expect(getSlot(document.body, 'query-builder')).toHaveAccessibleName('Filters')

		rerender(
			<Field>
				<Label as="span">Filters</Label>
				<QueryBuilder fields={fields} aria-label="Rules" />
			</Field>,
		)

		expect(getSlot(document.body, 'query-builder')).toHaveAccessibleName('Rules')
	})

	// A move of the focus between two parts of the builder does not touch it.
	it('touches the field when the focus leaves the builder', () => {
		const onBlur = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ filter: seed() }}>
				<QueryBuilder fields={fields} name="filter" onBlur={onBlur} />
				<FieldProbe name="filter" />
			</Form>,
		)

		const probe = getSlot(container, 'field-probe')

		const add = screen.getByRole('button', { name: 'Add' })

		fireEvent.blur(textInput(container), { relatedTarget: add })

		expect(probe).not.toHaveAttribute('data-touched', 'true')

		fireEvent.blur(add, { relatedTarget: null })

		expect(onBlur).toHaveBeenCalledTimes(2)

		expect(probe).toHaveAttribute('data-touched', 'true')
	})

	// The Add menu is a portal. It is in the builder, but not in the DOM of the
	// builder.
	it('does not touch the field when the focus moves into its portaled Add menu', () => {
		const { container } = renderUI(
			<PortalContext value={createFixedStore(document.body)}>
				<Form defaultValues={{ filter: seed() }}>
					<QueryBuilder fields={fields} name="filter" />
					<FieldProbe name="filter" />
					<button type="button">Outside</button>
				</Form>
			</PortalContext>,
		)

		const probe = getSlot(container, 'field-probe')

		const add = screen.getByRole('button', { name: 'Add' })

		act(() => add.focus())

		openAddMenu()

		act(() => addRuleItem().focus())

		act(() => addGroupItem().focus())

		expect(container.contains(addGroupItem())).toBe(false)

		expect(probe).not.toHaveAttribute('data-touched', 'true')

		act(() => screen.getByRole('button', { name: 'Outside' }).focus())

		expect(probe).toHaveAttribute('data-touched', 'true')
	})

	it('seeds the tree from Form.defaultValues and ignores its own defaultValue', () => {
		const { container } = renderUI(
			<Form defaultValues={{ filter: seed() }}>
				<QueryBuilder
					fields={fields}
					name="filter"
					defaultValue={createGroup('and', [createRule(fields[0]), createRule(fields[1])])}
				/>
			</Form>,
		)

		expect(allBySlot(container, 'query-rule')).toHaveLength(1)

		expect(textInput(container)).toHaveValue('Ada')
	})

	it('writes each edit to the field, and calls onValueChange', async () => {
		const onSubmit = vi.fn()

		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ filter: seed() }} onSubmit={onSubmit}>
				<QueryBuilder fields={fields} name="filter" onValueChange={onValueChange} />
			</Form>,
		)

		fireEvent.change(textInput(container), { target: { value: 'Grace' } })

		expect(onValueChange.mock.calls.at(-1)?.[0].children[0]).toMatchObject({ value: 'Grace' })

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(onSubmit.mock.calls.at(-1)?.[0].filter.children[0]).toMatchObject({ value: 'Grace' })
	})

	it('restores the field value on a reset of the Form', () => {
		const { container } = renderUI(
			<Form defaultValues={{ filter: seed() }}>
				<QueryBuilder fields={fields} name="filter" />
				<FormReset>Reset</FormReset>
			</Form>,
		)

		fireEvent.change(textInput(container), { target: { value: 'Grace' } })

		expect(textInput(container)).toHaveValue('Grace')

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		expect(textInput(container)).toHaveValue('Ada')
	})

	it('lets an explicit value win over the field', () => {
		const { container } = renderUI(
			<Form defaultValues={{ filter: seed() }}>
				<QueryBuilder fields={fields} name="filter" value={createGroup('and')} />
			</Form>,
		)

		expect(allBySlot(container, 'query-rule')).toHaveLength(0)
	})

	it('marks the root invalid on a field error, and takes the focus on a refused submit', async () => {
		const { container } = renderUI(
			<Form defaultValues={{ filter: seed() }} validate={{ filter: () => 'Add a filter.' }}>
				<QueryBuilder fields={fields} name="filter" aria-label="Filters" />
				<button type="submit">Submit</button>
			</Form>,
		)

		const root = screen.getByRole('group', { name: 'Filters' })

		expect(root).not.toHaveAttribute('aria-invalid')

		expect(root).not.toHaveAttribute('name')

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(root).toHaveAttribute('aria-invalid', 'true')

		expect(root).toHaveAttribute('data-invalid')

		expect(root.contains(document.activeElement)).toBe(true)
	})

	it('lets an explicit invalid win over the field error', async () => {
		const { container } = renderUI(
			<Form defaultValues={{ filter: seed() }} validate={{ filter: () => 'Add a filter.' }}>
				<QueryBuilder fields={fields} name="filter" aria-label="Filters" invalid={false} />
			</Form>,
		)

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(screen.getByRole('group', { name: 'Filters' })).not.toHaveAttribute('aria-invalid')
	})
})
