'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, FocusEvent } from 'react'
import { useCallback, useMemo, useState } from 'react'
import { ControlContext, useControl } from '../../../components/control/context'
import { useControlName } from '../../../components/control/use-control-name'
import { useControlProps } from '../../../components/control/use-control-props'
import { useControlScope } from '../../../components/control/use-control-scope'
import { Fieldset } from '../../../components/fieldset'
import { cn } from '../../../core/cn'
import { useStableEvent } from '../../../hooks/use-stable-event'
import { ControlScope } from '../../../primitives/control/context'
import { useFocusLeave } from '../../../primitives/focus/use-focus-leave'
import { useFormValue } from '../../../primitives/form/use-form-value'
import { k } from '../../../recipes/kata/query-builder'
import type { Orientation } from '../../../types/orientation'
import type { Responsive } from '../../../utilities/responsive'
import { adaptive } from '../../../utilities/responsive'
import { createGroup } from '../engine/query-node'
import type { QueryField, QueryGroup } from '../engine/types'
import type { QueryBuilderState } from './context'
import { QueryBuilderProvider } from './context'
import { QueryBuilderGroup } from './query-builder-group'
import { createQueryMove } from './query-builder-move'
import { useQueryBuilderDnd } from './use-query-builder-dnd'
import { useQueryBuilderKeepFocus } from './use-query-builder-keep-focus'
import { useQueryBuilderTree } from './use-query-builder-tree'

/** The slots of the query builder. */
const slots = k()

/** The default `orientation` of a {@link QueryBuilder}: the parts of a rule stack on a compact viewport, and share a row from medium. */
export const QUERY_BUILDER_ORIENTATION = adaptive({
	compact: 'vertical',
	medium: 'horizontal',
}) satisfies Responsive<Orientation>

/**
 * Props for {@link QueryBuilder}: the queryable `fields` and the controlled/uncontrolled query tree.
 * The root `<fieldset>` takes the rest. The builder writes its groups itself, so it takes no
 * `children`. `defaultValue` holds a query tree.
 */
export type QueryBuilderProps = Omit<
	ComponentProps<'fieldset'>,
	'children' | 'defaultValue' | 'name'
> & {
	/** Fields available to rules, each with a type and operator set. */
	fields: QueryField[]
	/** Controlled query tree. Pair it with `onValueChange`. */
	value?: QueryGroup
	/**
	 * Initial query tree when uncontrolled. Omitted, the tree starts as an empty
	 * `and` group. A bound field ignores it, because `Form.defaultValues` gives
	 * the start value.
	 */
	defaultValue?: QueryGroup
	/** Fires when an edit changes the query, with the next query tree. It also fires when a Form field holds the query. */
	onValueChange?: (value: QueryGroup) => void
	/**
	 * Binds the query tree to the enclosing Form field of this name (CONVENTIONS
	 * §7.2). An explicit `value` wins over the field. The builder registers its
	 * root under the name, so a refused submit
	 * moves the focus to the first part of the builder. The root `<fieldset>`
	 * does not take the name.
	 */
	name?: string
	/** Id for the root `<fieldset>`; resolves through the explicit prop, then an enclosing `<Control>` / `<Field>`. */
	id?: string
	/**
	 * Disables every control in the tree.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Shows the query and refuses each edit. The builder is a lock scope: each
	 * field is read-only, and each button and grip is inert, but each part stays
	 * in the tab order, so a reader can still reach and read the rules. A
	 * builder in a locked scope, such as a `Form` while a submit runs, is
	 * read-only too.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	readOnly?: boolean
	/**
	 * Forces the invalid state of the root `<fieldset>`. When omitted, the
	 * builder takes it from the bound Form field and the enclosing Control.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * Allows nested groups via an "Add group" action. Set `false` for a flat list
	 * of rules joined by AND/OR. The Add menu then becomes an "Add rule" button.
	 * @defaultValue true
	 */
	allowGroups?: boolean
	/**
	 * Shows the field selector of each rule. Set `false` for a single fixed
	 * field, such as a column-scoped filter, and give that one field in `fields`.
	 * @defaultValue true
	 */
	fieldSelector?: boolean
	/**
	 * The axis of the field, the operator, and the value of each rule:
	 * `vertical` stacks them at full width, and `horizontal` puts them in a row
	 * that wraps a part that cannot get its minimum width. A per-breakpoint map
	 * sets the axis from each breakpoint, mobile-first. A single value sets it at
	 * each width.
	 * @defaultValue {@link QUERY_BUILDER_ORIENTATION}
	 */
	orientation?: Responsive<Orientation>
	/**
	 * Keeps at least one rule in a query that has one. A group's sole remaining rule hides its
	 * remove control, so the builder can't be emptied. For always-on filters (a
	 * column filter) that must keep a rule to edit. The prop adds no rule, so an
	 * empty tree stays empty. Seed the first rule in `value` or `defaultValue`,
	 * as the grid column filter does.
	 * @defaultValue false
	 */
	requireRule?: boolean
	/**
	 * Lets the user move the nodes of the query, by drag, by keyboard, or from a
	 * move menu, among their siblings and from one group into another. Each child
	 * shows a grip before it when it can move: its group has more than one child,
	 * or the group is nested and the child can leave it. In its own group a node
	 * moves between the AND/OR separators, which stay in their positions. A node
	 * that moves into another group takes the combinator of the place that it
	 * enters, and each other node keeps its combinator. A pointer drag shows the
	 * node at the place under the pointer as it moves, also in another group: the
	 * innermost group at the height of the pointer. With the keyboard, Space lifts
	 * the node, the up and down arrows move it among its siblings, the arrow toward
	 * the end of the line moves it into the group next to it, and the arrow toward
	 * the start of the line moves it out of its group. A pointer drag calls
	 * `onValueChange` once, on the drop, and Escape cancels it. With the keyboard,
	 * each arrow key moves the node and calls `onValueChange`. A press on the grip
	 * opens the move menu, the path with one pointer and no drag (WCAG 2.2 SC
	 * 2.5.7). It offers "Move up", "Move down", "Move to top", and "Move to bottom"
	 * among the siblings, and "Move into group above", "Move into group below", and
	 * "Move out of group" where the arrow keys can make that move. Each item calls
	 * `onValueChange` once and is announced as a keyboard step. Under
	 * `requireRule`, the sole node of a group does not leave it.
	 * @defaultValue false
	 */
	reorder?: boolean
}

/**
 * Nested group/rule editor for boolean queries. Produces a tree of `and`/`or`
 * groups over typed field rules, controlled or uncontrolled through
 * `value`/`onValueChange`. It supplies field config and tree-edit actions to
 * its descendants via context.
 *
 * An add moves the focus to the first control of the new rule, and a removal
 * moves it to a neighbor (WCAG 2.4.3). The summary of its subtree describes
 * each nested group, so a screen reader can tell two groups apart.
 *
 * In a `<Field>` or `<Control>`, the root `<fieldset>` takes the id, the
 * description, and the validation state of that wrapper. The parts of the
 * tree do not, because the wrapper is for the whole builder.
 *
 * @remarks A field whose value is not a primitive, such as a related record or
 * a set of tokens, names a custom editor with its `editor` key, and a
 * `QueryValueEditorProvider` above the builder holds the editor. A `set`
 * operator with no custom editor edits its value with a `TagInput`.
 */
export function QueryBuilder({
	fields,
	value,
	defaultValue,
	onValueChange,
	name: nameProp,
	id,
	disabled: disabledProp,
	readOnly,
	invalid,
	'aria-describedby': ariaDescribedBy,
	allowGroups = true,
	fieldSelector = true,
	orientation = QUERY_BUILDER_ORIENTATION,
	requireRule = false,
	reorder = false,
	className,
	onFocus,
	onBlur,
	ref,
	...props
}: QueryBuilderProps) {
	const name = useControlName(nameProp)

	// The tree of a bound field with no value yet. It keeps its id across renders.
	const [empty] = useState(() => createGroup('and'))

	const form = useFormValue<QueryGroup>(name, {
		value,
		defaultValue: defaultValue ?? empty,
		onValueChange: onValueChange && ((next) => next && onValueChange(next)),
	})

	const shared = useControlProps({
		id,
		disabled: disabledProp,
		readOnly,
		invalid: form.invalid,
		explicitInvalid: invalid,
		'aria-describedby': ariaDescribedBy,
	})

	const scope = useControlScope(name, shared.id)

	// A fieldset is not a labelable element, so the Label of a Field names the
	// group through its id. An explicit name wins.
	const control = useControl()

	const labelledBy =
		props['aria-labelledby'] ??
		(props['aria-label'] === undefined ? control?.labelledBy : undefined)

	const disabled = Boolean(shared.disabled)

	// A read-only builder locks its parts. The scope ORs this with the locks
	// around it, so the builder never unlocks a locked scope or a submit.
	const locked = readOnly ?? control?.readOnly

	const { root, actions, register } = useQueryBuilderTree({
		fields,
		value: form.value ?? empty,
		onValueChange: form.setValue,
	})

	const getRoot = useStableEvent(() => root)

	// The builder is touched when the focus leaves it, and not when the focus
	// moves to a different part of it, such as the portaled Add menu or the
	// panel of a Select. The handler of the consumer cannot stop the touch.
	const focusLeave = useFocusLeave(form.setTouched)

	function handleFocus(event: FocusEvent<HTMLFieldSetElement>) {
		onFocus?.(event)

		focusLeave.onFocus(event)
	}

	function handleBlur(event: FocusEvent<HTMLFieldSetElement>) {
		onBlur?.(event)

		focusLeave.onBlur(event)
	}

	const [move] = useState(() => createQueryMove(getRoot))

	const dnd = useQueryBuilderDnd(reorder)

	const [builder, setBuilder] = useState<HTMLFieldSetElement | null>(null)

	const setRef = useComposedRefs(setBuilder, ref)

	useQueryBuilderKeepFocus(reorder ? builder : null)

	const getField = useCallback(
		(name: string) => fields.find((field) => field.name === name),
		[fields],
	)

	const state = useMemo<QueryBuilderState>(
		() => ({
			fields,
			getField,
			disabled,
			allowGroups,
			fieldSelector,
			orientation,
			requireRule,
			reorderable: reorder,
			dnd,
		}),
		[
			fields,
			getField,
			disabled,
			allowGroups,
			fieldSelector,
			orientation,
			requireRule,
			reorder,
			dnd,
		],
	)

	return (
		<QueryBuilderProvider state={state} actions={actions} register={register} move={move}>
			<Fieldset
				data-slot="query-builder"
				{...props}
				ref={setRef}
				id={scope.id}
				aria-labelledby={labelledBy}
				aria-describedby={shared['aria-describedby']}
				{...shared.validation}
				disabled={disabled}
				className={cn(slots.base, className)}
				onFocus={handleFocus}
				onBlur={handleBlur}
			>
				{/* The id and the description of a wrapper are for the root alone. */}
				<ControlContext value={undefined}>
					<ControlScope locked={locked}>
						{dnd ? <dnd.Board root={root} /> : <QueryBuilderGroup group={root} root />}
					</ControlScope>
				</ControlContext>
			</Fieldset>
		</QueryBuilderProvider>
	)
}
