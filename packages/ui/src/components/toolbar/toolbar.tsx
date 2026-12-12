'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps, KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { keepFocusOnPress } from '../../primitives/focus/focus-press'
import { useIntl } from '../../primitives/intl/context'
import type { ToolbarVariants } from '../../recipes/kata/toolbar'
import { k } from '../../recipes/kata/toolbar'
import type { AccessibleName } from '../../types/accessible-name'
import { noop } from '../../utilities/noop'
import { observeResizePausing } from '../../utilities/observe-resize-before-paint'
import { IconButton } from '../icon-button'
import { Menu, MenuContent, MenuTrigger } from '../menu'
import { TooltipGroup } from '../tooltip'
import type { ToolbarContextValue } from './context'
import { ToolbarContext } from './context'
import { TOOLBAR_ITEM_SELECTOR } from './toolbar-constants'
import { toolbarMessages } from './toolbar-messages'
import { PAGED_ATTRIBUTE, markOverflow, markPaged, nextPage } from './toolbar-overflow'
import { markRowEdges } from './toolbar-row-edges'

/**
 * Props for {@link Toolbar}. Requires `aria-label` or `aria-labelledby`.
 * `overflow="more"` takes a plain horizontal toolbar only.
 */
export type ToolbarProps = AccessibleName &
	Omit<ComponentProps<'div'>, 'aria-label' | 'aria-labelledby'> &
	(
		| (ToolbarVariants & {
				/**
				 * What the toolbar does with the items that its row cannot hold. With
				 * `wrap`, they wrap onto more rows. With `more`, the toolbar is one row,
				 * and they wait behind a More button at the end of the row.
				 * @defaultValue 'wrap'
				 */
				overflow?: 'wrap'
				moreMenu?: never
		  })
		| {
				orientation?: 'horizontal'
				variant?: 'plain'
				overflow: 'more'
				/**
				 * The rows of a Menu that More opens in place of the next page. It
				 * gets the index of the first child of the toolbar that the row
				 * cannot hold, so it gives the rows of that child and of each child
				 * after it. A press of the pointer on More or on a row leaves the
				 * focus where it is (`Menu` `keepFocus`), so a field keeps its caret.
				 * Leave it out, and More pages.
				 */
				moreMenu?: (first: number) => ReactNode
		  }
	)

/**
 * The page of a toolbar with More: the number of items of the caller before
 * it, the same number for each page before it, and where the focus goes when
 * it shows. @internal
 */
type ToolbarPage = { paged: number; back: readonly number[]; focus: 'page' | 'more' | null }

/**
 * A toolbar that groups related controls. It has roving-tabindex arrow-key
 * navigation along its `orientation`. Requires `aria-label`/`aria-labelledby`;
 * the group is never an unnamed `toolbar`. A consumer `ref` reaches the toolbar
 * element.
 *
 * The toolbar is one Tab stop. A `Checkbox` or a `Switch` in the toolbar is an
 * item of that stop, and the arrow keys move to it. A group in the toolbar
 * that has its own arrow keys, such as a `Segment`, keeps its own Tab stop and
 * its own keys. An arrow key from a control before the group moves the focus
 * into it.
 *
 * @remarks
 * A horizontal toolbar wraps onto more rows when it is narrow. A
 * `<ToolbarSeparator>` that then ends or starts a row separates nothing, so
 * the toolbar hides it, and each row starts at the edge of the toolbar. One
 * `ResizeObserver` on the toolbar measures the rows again when the toolbar
 * changes size. A vertical toolbar, or a horizontal toolbar on one row, shows
 * each separator.
 *
 * Along its axis, the hit area of each button fills half of the gap on each
 * side, in the toolbar and in a `<ToolbarGroup>`. The buttons keep their
 * space, and the pointer meets no dead space between two buttons. The hit
 * areas do not cross a `<ToolbarSeparator>`, and they do not grow on the cross
 * axis.
 *
 * The toolbar is a `<TooltipGroup>`. The first tooltip of its controls opens
 * after its delay. While a tooltip is open, and for 300 ms after it closes,
 * the tooltip of another control opens at once, with no animation.
 *
 * With `overflow="more"`, the toolbar is always one row. The items stay in
 * their order. An item that the row cannot hold leaves the row, and each item
 * after it leaves too, so the order of the items is their priority. A More
 * button then shows at the end of the row. A press on More shows the next
 * page: Back, and the items that left the row. If they do not fit, the page
 * has its own More. Back shows the page before, and so does Escape. More and
 * Back are a right and a left chevron, so they read as a pair. CSS
 * fits the row, so the server paints the fit and the toolbar keeps the height
 * of one row on each page. Give the items one height, as icon buttons have.
 * With `moreMenu`, More opens a Menu of the items that left the row, in place
 * of the next page, and a press of the pointer on it leaves the focus where it
 * is.
 *
 * @remarks With `overflow="more"`, the toolbar sets `inert` on each item that is
 * not on the row, so the arrow keys and the Tab key skip it, and a screen
 * reader does not read it. More and Back are in the arrow order. When the
 * focus is in the toolbar, a press on More moves it to the first item of the
 * next page, and Back moves it to More on the page before. A press that keeps the focus out of
 * the toolbar, such as in the toolbar of a Wysiwyg, moves no focus. Back and
 * More are named in the language of the reader.
 */
export function Toolbar({
	orientation = 'horizontal',
	variant,
	overflow = 'wrap',
	className,
	children,
	ref: consumerRef,
	onKeyDown,
	moreMenu,
	...labelProps
}: ToolbarProps) {
	const ref = useRef<HTMLDivElement>(null)

	const intl = useIntl()

	const more = overflow === 'more' && orientation === 'horizontal'

	// A new page is a new object, so the focus moves once for each page change.
	const [view, setView] = useState<ToolbarPage>({ paged: 0, back: [], focus: null })

	// The first child that the row cannot hold while the More Menu is open, or
	// `null` while it is closed.
	const [menuFrom, setMenuFrom] = useState<number | null>(null)

	// The Menu unmounts with no close when `moreMenu` goes, such as when a phone
	// turns. Close it here, so that it does not open again when `moreMenu`
	// comes back.
	if (!moreMenu && menuFrom !== null) setMenuFrom(null)

	// Roving and the row marks read `ref`, so a consumer `ref` joins it.
	const setRoot = useComposedRefs(ref, consumerRef)

	const handleKeyDown = useA11yRoving(ref, {
		itemSelector: TOOLBAR_ITEM_SELECTOR,
		orientation,
		// Single Tab stop: Tab enters and leaves the group; arrows move between controls.
		manageTabIndex: true,
	})

	// The rows change only when the toolbar changes size or axis. The layout
	// effect marks the rows before the first paint, and the observer runs after it.
	useLayoutEffect(() => {
		markRowEdges(ref.current, orientation)
	}, [orientation])

	// A toolbar with More marks its page, its row edges, and its row after each
	// render, before the paint, because a new page or new items change the row
	// while the size of the toolbar stays.
	useLayoutEffect(() => {
		if (!more) return

		const toolbar = ref.current

		markPaged(toolbar, view.paged)

		markRowEdges(toolbar, orientation)

		markOverflow(toolbar)
	})

	// After the marks, the focus goes where the page change sends it.
	useLayoutEffect(() => {
		if (view.focus === 'more') focusFromInput(moreButton(ref.current))
		else if (view.focus === 'page') focusFromInput(pageItem(ref.current))
	}, [view])

	useEffect(() => {
		const toolbar = ref.current

		if (!toolbar) return

		// A start mark can change the rows, and so the size of the toolbar in the
		// callback of its own observer. Thus a change of the start marks pauses the
		// observation until the next frame. The next delivery marks the same rows,
		// so it stops there.
		return observeResizePausing(toolbar, () => {
			const changed = markRowEdges(toolbar, orientation)

			if (more) markOverflow(toolbar)

			return changed ? noop : undefined
		})
	}, [orientation, more])

	const context = useMemo<ToolbarContextValue>(() => ({ orientation }), [orientation])

	/**
	 * Whether the focus is in the toolbar of `from`, so that it moves with the
	 * page. The toolbar comes from the event, and not from `ref`, so that no ref
	 * goes into a handler that render composes.
	 */
	function focusInside(from: Element): boolean {
		return from.closest('[role="toolbar"]')?.contains(from.ownerDocument.activeElement) ?? false
	}

	function showMore(event: MouseEvent<HTMLElement>) {
		const toolbar = event.currentTarget.closest<HTMLElement>('[role="toolbar"]')

		const next = toolbar ? nextPage(toolbar) : -1

		if (next === -1) return

		setView({
			paged: next,
			back: [...view.back, view.paged],
			focus: focusInside(event.currentTarget) ? 'page' : null,
		})
	}

	/** Shows the page before the current page. */
	function showBack(from: Element) {
		setView({
			paged: view.back.at(-1) ?? 0,
			back: view.back.slice(0, -1),
			focus: focusInside(from) ? 'more' : null,
		})
	}

	function handleEscape(event: KeyboardEvent<HTMLDivElement>) {
		if (!more || view.paged === 0 || event.key !== 'Escape') return

		// A portal in the toolbar, such as a Dialog of an item, sends its keys
		// through the React tree of the toolbar. Its Escape is its own.
		if (!event.currentTarget.contains(event.target as Node)) return

		event.preventDefault()

		event.stopPropagation()

		showBack(event.currentTarget)
	}

	const styles = k({ orientation, variant, overflow: more ? 'more' : 'wrap' })

	/**
	 * The More button, which pages on `onClick`, or opens the Menu of
	 * `moreMenu` with no `onClick`. A press that opens the Menu leaves the focus
	 * where it is, as the Menu does (`keepFocus`).
	 */
	function moreButtonElement(onClick: ((event: MouseEvent<HTMLElement>) => void) | null) {
		return (
			<IconButton
				lockable={false}
				tooltip
				aria-label={intl.formatMessage(toolbarMessages.more)}
				icon={ChevronRight}
				mirror
				onClick={onClick ?? undefined}
				onMouseDown={onClick ? undefined : keepFocusOnPress}
			/>
		)
	}

	return (
		<ToolbarContext value={context}>
			<div
				{...labelProps}
				ref={setRoot}
				data-slot="toolbar"
				role="toolbar"
				aria-orientation={orientation}
				// Roving takes no gate: the consumer's handler runs first, then roving.
				onKeyDown={composeEventHandlers(
					onKeyDown,
					(event: KeyboardEvent<HTMLDivElement>) => {
						handleEscape(event)

						handleKeyDown(event)
					},
					{ checkForDefaultPrevented: false },
				)}
				className={cn(styles.base, className)}
			>
				<TooltipGroup>
					{more && view.paged > 0 && (
						<IconButton
							data-slot="toolbar-back"
							lockable={false}
							tooltip
							aria-label={intl.formatMessage(toolbarMessages.back)}
							icon={ChevronLeft}
							mirror
							onClick={(event) => showBack(event.currentTarget)}
						/>
					)}
					{children}
					{more && (
						// The anchor is inert until the row marks show that an item left
						// the row, so the server markup and a toolbar that fits have no
						// More in the arrow order or the tree.
						<span data-slot="toolbar-more" inert className={styles.more}>
							{moreMenu ? (
								<Menu
									placement="bottom-end"
									sheet={false}
									keepFocus
									open={menuFrom !== null}
									onOpenChange={(open) => {
										const toolbar = ref.current

										setMenuFrom(open && toolbar ? Math.max(nextPage(toolbar), 0) : null)
									}}
								>
									<MenuTrigger>{moreButtonElement(null)}</MenuTrigger>
									<MenuContent>{menuFrom !== null && moreMenu(menuFrom)}</MenuContent>
								</Menu>
							) : (
								moreButtonElement(showMore)
							)}
						</span>
					)}
				</TooltipGroup>
			</div>
		</ToolbarContext>
	)
}

/** The More button of a toolbar with More. @internal */
function moreButton(toolbar: HTMLElement | null): HTMLElement | null {
	return toolbar?.querySelector<HTMLElement>(':scope > [data-slot="toolbar-more"] button') ?? null
}

/**
 * The first item of the current page of a toolbar with More: the first control
 * after Back that is not paged out and not below the row.
 * @internal
 */
function pageItem(toolbar: HTMLElement | null): HTMLElement | null {
	if (!toolbar) return null

	for (const item of toolbar.querySelectorAll<HTMLElement>(TOOLBAR_ITEM_SELECTOR)) {
		if (item.closest('[data-slot="toolbar-back"], [data-slot="toolbar-more"], [inert]')) continue

		if (item.closest(`[${PAGED_ATTRIBUTE}]`)) continue

		return item
	}

	return null
}
