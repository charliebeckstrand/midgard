'use client'

import { Search } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Activity, useLayoutEffect, useMemo, useRef } from 'react'
import type { KeybindingFilter, KeybindingsMap } from 'tinykeys'
import { defaultKeybindingsHandlerIgnore } from 'tinykeys'
import { useControllableFlag } from '../../hooks/use-controllable'
import { useKeybindings } from '../../hooks/use-keybindings'
import { ControlActions } from '../../primitives/control/control-actions'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { keepInputFocus } from '../../primitives/focus/focus-press'
import { useFocusPanelReturn } from '../../primitives/focus/use-focus-panel-return'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages, intlMessages } from '../../primitives/intl/intl-messages'
import { PanelClose } from '../../primitives/panel/panel-close'
import { DeferredQueryContext, QueryContext } from '../../primitives/query/context'
import { useQueryValue } from '../../primitives/query/use-query-value'
import { VirtualItemSourceContext } from '../../primitives/virtual/context'
import { k } from '../../recipes/kata/command-palette'
import type { DialogPanelVariants } from '../../recipes/kata/dialog'
import { hasContent } from '../../utilities/children'
import { isComposing } from '../../utilities/is-composing'
import { isCoveredByOverlay } from '../../utilities/layer-stack'
import { NO_HOVER_QUERY, matchesMediaQuery } from '../../utilities/media-query'
import { resolveOption } from '../../utilities/resolve-option'
import { ButtonCloseX } from '../button/button-close-x'
import type { DialogHeight, DialogProps } from '../dialog'
import { Dialog, DialogBody, DialogFooter, DialogPanel } from '../dialog'
import { Icon } from '../icon'
import { Input } from '../input'
import type { ClearableOptions } from '../input/input-clearable'
import type { LoadingProps } from '../loading'
import { Loading } from '../loading'
import type { CommandPaletteClose } from './command-palette-close'
import { useCommandPaletteState } from './use-command-palette-state'

const messages = defineMessages({
	placeholder: {
		id: 'ui.commandPalette.placeholder',
		defaultMessage: 'Type a command or search',
		description: 'The placeholder of the search field of the command palette, and its name.',
	},
	label: {
		id: 'ui.commandPalette.label',
		defaultMessage: 'Command palette',
		description:
			'The name of the dialog that searches the commands of an app. It has no visible title.',
	},
})

/** The defaults of `loading`: those of {@link Loading}. */
const LOADING_DEFAULTS: CommandPaletteLoadingOptions = {}

/** The slots of the result area. */
const results = k()

// The filters of the shortcut. Each palette skips a press that an earlier handler
// took, so that one press toggles one palette. Each palette also skips the OS
// auto-repeat of a held chord, so a held key toggles the palette one time, and a
// keydown during an IME composition. A closed palette also skips a press in a
// form field, as the other keybindings do, so the key stays with the field. The
// tinykeys default skips the repeat and the composition too, but it reads only
// `isComposing`, which Safari leaves false. An open palette holds the focus, so it
// takes the press from its own search field and closes.
const IGNORE_TAKEN: KeybindingFilter = (event) =>
	event.defaultPrevented || event.repeat || isComposing(event)

const IGNORE_TAKEN_OR_FIELD: KeybindingFilter = (event) =>
	event.defaultPrevented || isComposing(event) || defaultKeybindingsHandlerIgnore(event)

/** The options of the `loading` feature prop of {@link CommandPalette}: the look and the label of its {@link Loading}. */
export type CommandPaletteLoadingOptions = Pick<LoadingProps, 'variant' | 'color' | 'label'>

/**
 * Props for {@link CommandPalette}. The open state (`open` or `defaultOpen`) comes
 * from {@link DialogProps}. The
 * panel `<div>` of the dialog takes the rest, except the keys that Motion gives a
 * meaning of its own. The palette sets the `role` and the `aria-label` of the panel.
 */
export type CommandPaletteProps = Pick<DialogProps, 'open' | 'defaultOpen'> &
	Omit<
		ComponentProps<'div'>,
		'children' | 'role' | 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
	> & {
		/** The width of the panel, as the `width` of {@link DialogPanel} gives it. @defaultValue '2xl' */
		width?: DialogPanelVariants['width']
		/**
		 * How the panel takes the height of its content, as the `height` of
		 * {@link DialogPanel} gives it. With `fit`, it travels between the heights of
		 * the results and of a `page`.
		 * @defaultValue 'auto'
		 */
		height?: DialogHeight
		/**
		 * Fires when the palette asks for a new open state, with that state. It asks
		 * for `true` from `triggerShortcut` while closed. It asks for `false` from
		 * `triggerShortcut`, Escape, a backdrop click, the X close, a
		 * {@link CommandPaletteClose}, or a selected item while open.
		 */
		onOpenChange?: (open: boolean) => void
		/**
		 * Controlled query of the search field. Pair it with `onQueryChange`. The
		 * palette clears a query that it holds when it closes. A controlled query
		 * stays across a close, so the owner can open the palette again on the same
		 * query, or clear it.
		 * @defaultValue Uncontrolled, with an empty query on each open.
		 */
		query?: string
		/** Fires when the reader edits the search field, with the new query. */
		onQueryChange?: (query: string) => void
		/**
		 * Fires when the keyboard highlight moves, with the key of the highlighted
		 * option, or `null` when nothing is highlighted. In
		 * {@link CommandPaletteItems}, the key is the `getKey` of the item.
		 * Elsewhere, it is the id of the option.
		 *
		 * Focus stays in the search field and the highlight moves by
		 * `aria-activedescendant`, so the only readout was that attribute. Use it to
		 * preview the highlighted command beside the palette, or to prefetch what it
		 * will need. An arrow key, a filter change that reseats the highlight on the
		 * top result, and the close that clears it all report. On a device with no
		 * hover, a filter change clears the highlight and reports `null`.
		 */
		onActiveChange?: (optionKey: string | null) => void
		/**
		 * Whether the results of the query are still to come, such as while the owner
		 * waits for the reader to stop typing. A spinner then takes the place of the
		 * clear button, as in a `SearchInput`. An empty listbox shows no "No results",
		 * because the search did not look yet. An object gives the indicator another
		 * look or another label.
		 * @defaultValue false
		 */
		loading?: boolean | CommandPaletteLoadingOptions
		/**
		 * Search-input placeholder text; also names the combobox input and the
		 * listbox via `aria-label`, since the palette has no visible heading.
		 *
		 * @defaultValue `'Type a command or search'`, in the language of the reader.
		 */
		placeholder?: string
		/**
		 * Content at the end of the search field, inside its frame, such as an
		 * `IconButton` that scans a code in place of text.
		 *
		 * @defaultValue No content.
		 */
		suffix?: ReactNode
		/**
		 * Shows a clear button in the search field while it holds a query, before the
		 * `suffix`. The button empties the query, and the focus stays in the field. The
		 * `label` option names the button, by default `'Clear'` in the language of the
		 * reader.
		 * @defaultValue false
		 */
		clearable?: boolean | ClearableOptions
		/**
		 * Controls between the search field and the X close, such as a `Segment`
		 * that selects where to search. They have the size of the search field, so a
		 * `Segment` is as high as the field. A press on a button there does not move
		 * the focus, so the search field still gets the keys.
		 *
		 * @defaultValue No controls.
		 */
		actions?: ReactNode
		/** Closes the palette on a click of the backdrop. @defaultValue true */
		dismissOnBackdrop?: boolean
		/**
		 * Content of a footer row under the results, such as your own actions. The
		 * X close beside the search field closes the palette, so a footer needs no
		 * close action. A {@link CommandPaletteClose} in it adds a labeled one.
		 *
		 * @defaultValue No footer row.
		 */
		footer?: ReactNode
		/**
		 * A page in the place of the search, such as the details of the item that the
		 * reader picked. Build it from `DialogHeader`, `DialogBody`, and
		 * `DialogFooter`, with a `DialogTitle` that names the panel and a way back,
		 * such as a breadcrumb. The search comes back when the page leaves, with its query,
		 * its highlight, and its scroll place. The item that opens the page takes
		 * `closeOnAction={false}`.
		 *
		 * @defaultValue No page.
		 */
		page?: ReactNode
		/**
		 * Global shortcut that toggles the palette; tinykeys syntax, e.g.
		 * `'$mod+KeyK'` (⌘K / Ctrl+K). Array for multiple bindings, `false` to
		 * disable.
		 *
		 * @defaultValue '$mod+KeyK'
		 * @remarks Bound document-wide. A closed palette does not open from a form
		 * field or a contenteditable element, so the key stays with what the reader
		 * types in. An open palette closes from its own search field, but not while an
		 * overlay is open over it, such as a drawer that a `page` opened. One press
		 * toggles one palette: an open palette takes the press first, and a press
		 * that an earlier handler took (`preventDefault`) toggles no palette.
		 * The OS auto-repeat of a held shortcut and a keydown during an IME
		 * composition do not toggle the palette.
		 */
		triggerShortcut?: string | string[] | false
		/**
		 * Items to render in the palette. Read the deferred query with
		 * {@link useCommandPaletteDeferredQuery}, and filter against it to keep
		 * typing responsive. Render a list of items through
		 * {@link CommandPaletteItems}: past 100 items, it renders only the items in
		 * view, and the arrow keys move through the full set by index. The
		 * `DialogBody` of the palette is its scroller: it grows with the rows up to
		 * the cap of the panel in the viewport, and then scrolls.
		 */
		children: ReactNode
	}

const DEFAULT_TRIGGER_SHORTCUT = '$mod+KeyK'

/**
 * A dialog that searches a list of commands and runs the one that the reader
 * picks. Items read the query via {@link useCommandPaletteDeferredQuery}
 * for client-side filtering. Drives open state controlled (`open`/`onOpenChange`)
 * or uncontrolled (`defaultOpen`), as {@link Dialog} does. The query is
 * controlled (`query`/`onQueryChange`) or held by the palette. An uncontrolled
 * palette opens from `triggerShortcut` alone.
 *
 * @remarks Focus moves into the search input on open via the Dialog
 * `initialFocus`. Arrow keys drive a virtual roving highlight via
 * `aria-activedescendant` while focus stays on the input. A filter change
 * moves the highlight to the top result, so Enter runs it. An Enter that lands
 * before the deferred results catch up waits for them, and then runs the top
 * result. On a device with no hover, such as a phone, a filter change clears
 * the highlight, and only an arrow key sets it. The listbox owns only options (`aria-required-children`),
 * so the no-results message lives in a sibling live `<output>`. The output
 * stays in the accessibility tree, and the palette writes its text when the
 * filtered set of a query empties, so the change of text announces. A query of
 * only white space is no query. With no query, an empty listbox shows no
 * message, so the items can show only after the reader types. While no option
 * matches, the input reports `aria-expanded="false"`. A windowed
 * {@link CommandPaletteItems} inside `children` registers its item source, so
 * the highlight reaches items outside the rendered window.
 * Roving type-ahead stays off: the search input owns every printable key.
 * An X close at the end of the line of the search field closes the palette.
 * A `page` hides the search and takes its place in the same panel, and the focus
 * goes to the dialog. When the page leaves, the search field takes the focus. On
 * a device with no hover, the dialog keeps it, so no keyboard opens.
 * The panel grows with the results up to its cap in the viewport, and the
 * results then scroll. The dialog panel of the palette stamps `data-open`
 * while it is open.
 */
export function CommandPalette({
	open: openProp,
	defaultOpen,
	onOpenChange,
	query: queryProp,
	onQueryChange,
	onActiveChange,
	loading,
	placeholder: placeholderProp,
	suffix,
	clearable = false,
	actions,
	dismissOnBackdrop = true,
	footer,
	page,
	width = '2xl',
	height,
	className,
	triggerShortcut = DEFAULT_TRIGGER_SHORTCUT,
	children,
	...props
}: CommandPaletteProps) {
	// Controlled when `open` is passed; otherwise uncontrolled from `defaultOpen`,
	// as in Dialog. The shortcut, the items, and the dialog share this one setter.
	const [open, setOpen] = useControllableFlag({
		value: openProp,
		defaultValue: defaultOpen,
		onValueChange: onOpenChange,
	})

	const intl = useIntl()

	const indicator = resolveOption(loading, LOADING_DEFAULTS)

	const placeholder = placeholderProp ?? intl.formatMessage(messages.placeholder)

	const {
		query,
		deferredQuery,
		setQuery,
		listboxId,
		inputRef,
		attachList,
		empty,
		onKeyDown,
		virtualSources,
	} = useCommandPaletteState({ open, query: queryProp, onQueryChange, onActiveChange })

	const triggerBindings = useMemo<KeybindingsMap>(() => {
		if (triggerShortcut === false) return {}

		const keys = Array.isArray(triggerShortcut) ? triggerShortcut : [triggerShortcut]

		const toggle = (event: KeyboardEvent) => {
			event.preventDefault()

			setOpen(!open)
		}

		return Object.fromEntries(keys.map((key) => [key, toggle]))
	}, [triggerShortcut, open, setOpen])

	// A `page` can open an overlay over the palette, such as a drawer with a form. A close of
	// the palette would close that overlay too, and drop what the reader typed in it. The list
	// tells where the palette is, because it stays in the document while the page hides the search.
	const covered = () => {
		const list = document.getElementById(listboxId)

		return list !== null && isCoveredByOverlay(list)
	}

	// An open palette listens in the capture phase, so it takes the press before
	// a closed palette on the page can open over it.
	useKeybindings(triggerBindings, {
		ignore: open ? (event) => IGNORE_TAKEN(event) || covered() : IGNORE_TAKEN_OR_FIELD,
		capture: open,
	})

	const queryValue = useQueryValue(query, deferredQuery)

	// The rendered results are those of the deferred query. With no query, an
	// empty list means that the items show only after the reader types, so the
	// palette writes no "No results".
	const searched = deferredQuery.trim() !== ''

	const paged = hasContent(page)

	// The page hides the search with the focus in it. The focus goes to the dialog, as at
	// the open of a panel with no `initialFocus`, so a screen reader reads the name of the page.
	const searchRef = useFocusPanelReturn(!paged, (search) =>
		search.closest<HTMLElement>('[role="dialog"]'),
	)

	const wasPaged = useRef(paged)

	// The way back leaves with the page. The search field takes the focus, so the arrow keys go on
	// from the highlight. On a device with no hover, the focus would open the on-screen keyboard
	// over the results, so the dialog keeps it.
	useLayoutEffect(() => {
		if (wasPaged.current && !paged && !matchesMediaQuery(NO_HOVER_QUERY)) {
			focusFromInput(inputRef.current, { preventScroll: true })
		}

		wasPaged.current = paged
	}, [paged, inputRef])

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogPanel
				{...props}
				// The palette floats near the top at each width. On a phone, the keyboard
				// then covers no part of the search field, so the field does not move
				// when the keyboard opens. The panel only stops at the keyboard.
				align="top"
				dismissOnBackdrop={dismissOnBackdrop}
				width={width}
				height={height}
				className={className}
				initialFocus={inputRef}
				// Names the dialog directly; the palette has no visible heading.
				aria-label={intl.formatMessage(messages.label)}
				// The palette renders its own footer from `footer`, inside the query
				// context, so the dialog adds none.
				footer={false}
			>
				<QueryContext value={queryValue}>
					{/* A filtering consumer reads the deferred query alone, so a keystroke
					    renders it one time and not also on the pass of the live query. */}
					<DeferredQueryContext value={deferredQuery}>
						{/* A hidden search keeps its results, its highlight, and its scroll place. */}
						<Activity mode={paged ? 'hidden' : 'visible'}>
							<div ref={searchRef} className="contents">
								<div data-slot="command-palette-search" className={results.search}>
									<div className={results.field}>
										<Input
											ref={inputRef}
											prefix={<Icon icon={Search} />}
											suffix={
												indicator ? (
													<>
														<Loading {...indicator} />
														{suffix}
													</>
												) : (
													suffix
												)
											}
											clearable={indicator ? false : clearable}
											role="combobox"
											aria-label={placeholder}
											// The listbox collapses on zero results, so the combobox reports it
											// collapsed then (APG).
											aria-expanded={open && !empty}
											aria-haspopup="listbox"
											aria-controls={listboxId}
											aria-autocomplete="list"
											data-slot="command-palette-input"
											placeholder={placeholder}
											value={query}
											onChange={(event) => setQuery(event.target.value)}
											onKeyDown={onKeyDown}
										/>
									</div>
									{hasContent(actions) && (
										<ControlActions
											data-slot="command-palette-actions"
											// The controls are beside the field, not in it, so they keep its size.
											data-density={undefined}
											className={results.actions}
										>
											{actions}
										</ControlActions>
									)}
									<PanelClose>
										<ButtonCloseX slot="command-palette-dismiss" />
									</PanelClose>
								</div>
								{/* A press on the chrome of the list, such as a heading or the gap
								    between the rows, keeps the focus on the input, as a row does. */}
								<DialogBody onMouseDown={keepInputFocus} className={results.base}>
									<div
										ref={attachList}
										id={listboxId}
										role="listbox"
										aria-label={placeholder}
										data-slot="command-palette-list"
									>
										<VirtualItemSourceContext value={virtualSources}>
											{children}
										</VirtualItemSourceContext>
									</div>
								</DialogBody>
								{/* The listbox owns only options (`aria-required-children`), so the
								    no-results status is an `<output>` after the body, which hides
								    while the listbox is empty. The status stays in the accessibility
								    tree, and it holds text only on zero results for a query: a live
								    region speaks only a change of text. */}
								<output
									data-slot="command-palette-no-results"
									className={results.empty}
									onMouseDown={keepInputFocus}
								>
									{empty && searched && !indicator
										? intl.formatMessage(intlMessages.noResults)
										: null}
								</output>
								{hasContent(footer) && (
									<DialogFooter data-slot="command-palette-footer">{footer}</DialogFooter>
								)}
							</div>
						</Activity>
					</DeferredQueryContext>
				</QueryContext>

				{page}
			</DialogPanel>
		</Dialog>
	)
}
