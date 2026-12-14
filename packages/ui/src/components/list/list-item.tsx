'use client'

import type { ComponentProps, ElementType, FocusEvent, KeyboardEvent, ReactNode } from 'react'
import { useMemo } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useAriaIds } from '../../hooks/use-aria-ids'
import { useKeyedValue } from '../../hooks/use-keyed-value'
import type { PolymorphicProps } from '../../primitives/polymorphic'
import { Polymorphic } from '../../primitives/polymorphic'
import { k } from '../../recipes/kata/list'
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip'
import type { ListItemContextValue, ListRowPosition } from './context'
import {
	ListItemContext,
	ListItemRevealContext,
	useListContext,
	useListItemContext,
} from './context'
import type { ListDndParts } from './list-dnd'
import { ListHandle } from './list-handle'
import { ListItemMenu } from './list-item-menu'
import { ListRevealText } from './list-reveal-text'
import { hasCutLines, useListItemRevealState } from './use-list-item-reveal-state'

/**
 * Props for {@link ListItem}: `prefix`/`suffix` slots plus the content area's
 * polymorphic `as`/`href` host attributes.
 *
 * @typeParam Fallback - Element the content area renders when `href` is absent;
 *   its props type constrains the non-link arm. Defaults to `'div'`.
 */
export type ListItemProps<Fallback extends ElementType = 'div'> = {
	/** Content rendered before the main content; replaces the auto-inserted `<ListHandle>` when provided. */
	prefix?: ReactNode
	/** Content rendered after the main content, before the auto-inserted `<ListItemMenu>`. */
	suffix?: ReactNode
	/**
	 * Makes the row act on activation, which decides the content column's
	 * muted-to-full text and the row's hover wash and pointer. All three follow
	 * the hover of the whole row.
	 *
	 * Derived from `href` and `onClick` when omitted, which is right for a row that
	 * carries its own handler. Set it where the derivation cannot see the truth.
	 * Examples are a row whose only handler sits on a child, and one that is a
	 * target in name only.
	 *
	 * @remarks
	 * The row-wide hit area follows the row's own handler, not this prop. A forced
	 * `interactive` on a row whose handler sits on a child leaves that child the
	 * target, rather than covering it. The Tab stop of a reorderable row also
	 * follows the handler, not this prop.
	 *
	 * @defaultValue `false`, or `true` with an `href` or an `onClick`.
	 */
	interactive?: boolean
	/**
	 * Rounds the row's hover and focus wash. The `separated` and `solid` variants
	 * are rounded already; this is for the `plain` and `outline` rows, whose wash
	 * would otherwise paint a square block.
	 *
	 * @remarks
	 * The row itself keeps square corners, so the dividers between rows stay
	 * straight lines. The wash paints on a rounded layer inside the row, set in
	 * from its edges. The keyboard focus ring stays on the square row.
	 * @defaultValue false
	 */
	rounded?: boolean
	className?: string
	/**
	 * Element rendered for the content area when no `href` is given: an
	 * intrinsic tag (`'button'`, `'span'`) or a custom component. Ignored when
	 * `href` is set, which always renders the app-registered router link.
	 * Without `as`, a row with `onClick` renders a `<button>`, so the keyboard
	 * can reach and activate it. Its children must then be phrasing content.
	 *
	 * @defaultValue A `'button'` with `onClick`, or a `'div'` without it.
	 */
	as?: Fallback
	// The content area is the link switch: with `href` set it renders the
	// app-registered router link, the `as` element otherwise. An `onClick` here
	// lands on that content area and marks the row interactive. `prefix` is a
	// string-typed RDFa global we repurpose as a slot; `ref` is owned by the
	// `<li>`.
} & PolymorphicProps<Fallback, 'prefix' | 'ref'>

/**
 * A row within a {@link List}, rendered as `<li>` with `prefix`/`suffix` slots
 * around a polymorphic content area. That area switches to the app's router link
 * when `href` is set, and otherwise renders the `as` element (`'div'` by
 * default, or `'button'` for a row with `onClick`). A
 * content area that acts on activation (`href` or `onClick`) counts as
 * interactive and takes the muted text plus hover and pointer treatment. Its hit
 * area covers the whole painted row, the padding and the slot chrome included. In
 * a reorderable list it wires the drag/keyboard bindings and auto-inserts a
 * {@link ListHandle} as the prefix unless one is supplied, and a
 * {@link ListItemMenu} after the suffix. An interactive row also
 * takes a hover wash, doubled inside a glass parent. On a coarse pointer, an
 * interactive row is at least 44 px tall (`touch-pitch-row`). Density-scaled.
 *
 * @remarks
 * A row whose own content area carries the handler stretches that hit area over
 * the row, through a pointer-capturing `::after`. A press or a hover on the
 * padding or the gap therefore reads the same as one on the label. The `prefix`
 * and `suffix` slots step over that overlay and stay pressable. The children of
 * the content area do not, which is why a trailing control belongs in `suffix`. The
 * overlay also takes the pointer off the label text, so such a row gives up text
 * selection.
 *
 * A reorderable row adds exactly one Tab stop of its own. A content area with
 * `href` or `onClick` is focusable, so the reorder keys ride it and the `<li>`
 * takes no focus. The `<li>` keeps only the drag node and the transform. In a row
 * with no such handler, the `<li>` is the stop. The `interactive` prop does not
 * move the stop. A focusable child, such as a checkbox or the button of the
 * auto-inserted {@link ListItemMenu}, keeps its own stop.
 *
 * While a {@link ListLabel} or a {@link ListDescription} of the row truncates,
 * a hover of the row and a keyboard focus in the row show the text of each line
 * that truncates in a tooltip (WCAG 1.4.10). The row holds that text, so the
 * tooltip adds no description.
 *
 * @typeParam Fallback - Element the content area renders when no `href` is
 *   given; selected via `as`.
 * @remarks Client component.
 */
export function ListItem<Fallback extends ElementType = 'div'>({
	prefix,
	suffix,
	children,
	className,
	href,
	type,
	interactive: interactiveProp,
	rounded = false,
	as: asProp,
	...props
}: ListItemProps<Fallback>) {
	const item = useListItemContext()

	const { id, setNodeRef, describedBy, dragging, index, position, contentId: rowContentId } = item

	// The list's own `interactive` is the reorder wiring; the row's is the
	// content area's activation treatment. Alias the former to keep them apart.
	const {
		variant,
		handle,
		interactive: reorderable,
		disabled,
		liftedStore,
		onItemKeyDown,
		onItemBlur,
		dnd,
	} = useListContext()

	// The row reads its own lift, so a lift renders only the rows that lift and drop.
	const lifted = useKeyedValue(liftedStore, id)

	// Whether the content area itself acts on activation. Read the handler's
	// value, not its key: `onClick={enabled ? open : undefined}` leaves the key on
	// an inert row, which `in` would still count as a target.
	const onClickSet = (props as { onClick?: unknown }).onClick !== undefined

	const activates = href !== undefined || onClickSet

	// A row that navigates and a row that fires a handler read the same to the
	// user, so both take the interactive treatment. The prop overrides the
	// reading, for the rows whose activation the derivation cannot see.
	const interactive = interactiveProp ?? activates

	// A `<div>` with a click handler is not focusable and takes no Enter or
	// Space, so a row with `onClick` and no `as` renders a `<button>`. The
	// default is reached only when `Fallback` was left at its `'div'` default.
	// The global attributes of a `<div>` row also fit a `<button>`, so the cast
	// is sound at runtime.
	const as = asProp ?? ((href === undefined && onClickSet ? 'button' : 'div') as Fallback)

	// The content column is only `flex-1`: the row's padding, the gaps, and the
	// prefix / suffix chrome lie outside it, so a press there hit the `<li>`, which
	// acts on nothing. Stretching the content area over the row hands the whole
	// painted surface to the one handler.
	//
	// It needs both readings, because the overlay can only deliver a press to the
	// content area. A row marked interactive for a handler that sits on a child
	// would cover that child instead, and a row that suppresses the treatment
	// would grow a target it does not paint.
	const stretched = interactive && activates

	// One row, one Tab stop of its own. An activatable content area is focusable
	// already, so the reorder gestures ride it rather than the `<li>`. Wiring both
	// put two stops on each row: one to move it, one to open it. Read `activates`,
	// not `interactive`. The prop sets the treatment, and a link stays focusable
	// when the prop is false.
	const stopOnContent = reorderable && activates
	const stopOnRow = reorderable && !activates

	// The content area is also where `props` lands, so the row's own handlers are read out and
	// composed rather than left to fight the spread: whichever order they went in, one side would
	// silently win, and a consumer passing `onKeyDown` quietly turning off reordering for that row
	// is a bug nothing points at. Theirs runs first, then the gesture.
	// The move menu of a reorderable row takes its name from the content area,
	// whose id the consumer can set. The row gives the menu the id that the area
	// renders.
	const {
		id: contentId = rowContentId,
		onKeyDown: consumerKeyDown,
		onBlur: consumerBlur,
		'aria-describedby': consumerDescribedBy,
	} = props as {
		id?: string
		onKeyDown?: (event: KeyboardEvent) => void
		onBlur?: (event: FocusEvent) => void
		'aria-describedby'?: string
	}

	const labelled = useMemo(() => ({ ...item, contentId }), [item, contentId])

	// The row triggers the truncation reveal: the overlay of a row that acts takes
	// the pointer off its text, and the Tab stop is the row or its content area.
	const [reveal, cutLines] = useListItemRevealState()

	// The React Compiler reads a property that holds a ref as a ref read in the render, and skips
	// the component. The trigger therefore takes the ref through its own name.
	const { armRef } = reveal

	// The reorder props come after the spread, so they must keep the consumer description. The
	// consumer ids come first, then the id of the reorder instructions. When the `<li>` is the
	// stop, the consumer description stays on the content area, and the `<li>` gets only the
	// instructions.
	const reorderDescribedBy = useAriaIds(stopOnContent && consumerDescribedBy, describedBy)

	const reorderProps = {
		// The library's stop wins over a consumer `tabIndex`: a reorderable row has to be reachable,
		// and a row that is silently unreachable reads as the feature being broken.
		tabIndex: 0,
		'aria-describedby': reorderDescribedBy,
		onKeyDown: (event: KeyboardEvent) => {
			if (stopOnContent) consumerKeyDown?.(event)

			// Keys bubbling from focusable descendants (buttons, inputs) belong to
			// them, not the reorder gestures.
			if (event.target !== event.currentTarget) return

			onItemKeyDown(id, event)
		},
		onBlur: (event: FocusEvent) => {
			if (stopOnContent) consumerBlur?.(event)

			onItemBlur()
		},
	}

	const slots = k({ variant, lifted, interactive, stretched, rounded })

	const row = {
		ref: setNodeRef,
		...(stopOnRow ? reorderProps : {}),
		'data-slot': 'list-item',
		'data-item-id': id,
		'data-index': index,
		...positionProps(index, position),
		'data-dragging': dataAttr(dragging),
		'data-lifted': dataAttr(lifted),
		'data-interactive': dataAttr(interactive),
		'data-disabled': dataAttr(disabled),
		className: cn(slots.item, className),
	}

	const content = (
		<>
			{prefix ?? (handle ? <ListHandle /> : null)}
			<Polymorphic
				as={as}
				href={href}
				id={contentId}
				className={slots.content}
				{...props}
				// After the spread, so a stray `undefined` keeps the default.
				type={rowType(type, href, as)}
				{...(stopOnContent ? reorderProps : {})}
				// The keyboard model and a kata rule select this anchor, so it comes after
				// the consumer spread (CONVENTIONS.md §3.9).
				data-slot="list-item-content"
			>
				{children}
			</Polymorphic>
			{suffix}
			{handle ? <ListItemMenu /> : null}
		</>
	)

	return (
		<ListItemContext value={labelled}>
			<ListItemRevealContext value={reveal}>
				<Tooltip echo disabled={!hasCutLines(cutLines)}>
					<TooltipTrigger ref={armRef}>
						<ListItemRow id={id} parts={dnd} {...row}>
							{content}
						</ListItemRow>
					</TooltipTrigger>

					<TooltipContent>
						<ListRevealText lines={cutLines} />
					</TooltipContent>
				</Tooltip>
			</ListItemRevealContext>
		</ListItemContext>
	)
}

/**
 * The attributes of a row in a windowed list: its place for AT, and the room
 * above it. The first row after rows that do not render, such as the rows
 * between a kept row and the window, takes their height as its top margin.
 *
 * @internal
 */
function positionProps(index: number | undefined, position: ListRowPosition | undefined) {
	if (index === undefined || position === undefined) return {}

	return {
		'aria-posinset': index + 1,
		'aria-setsize': position.count,
		style: position.gap > 0 ? { marginTop: position.gap } : undefined,
	}
}

/**
 * The `<li>` of a {@link ListItem}. A reorderable row is a dnd-kit sortable item
 * after the dnd-kit parts arrive (see `useListDnd`), and a plain `<li>` before.
 */
function ListItemRow({
	id,
	parts,
	...row
}: ComponentProps<'li'> & Pick<ListItemContextValue, 'id'> & { parts: ListDndParts | undefined }) {
	if (parts === undefined) return <li {...row} />

	return <parts.Row {...row} id={id} />
}

/**
 * The `type` of the content area. A row button acts and never submits a form,
 * so it takes `button` when the caller gives no type. A link and another
 * element take only the caller type.
 *
 * @internal
 */
function rowType(type: string | undefined, href: string | undefined, as: ElementType) {
	return type ?? (href === undefined && as === 'button' ? 'button' : undefined)
}
