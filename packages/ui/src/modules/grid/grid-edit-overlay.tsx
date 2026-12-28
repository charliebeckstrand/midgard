'use client'

import type { ReactNode, RefObject } from 'react'
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '../../components/button'
import { Dialog, DialogBody, DialogFooter, DialogPanel, DialogTitle } from '../../components/dialog'
import { Drawer, DrawerBody, DrawerFooter, DrawerPanel, DrawerTitle } from '../../components/drawer'
import { Field, Label, Message } from '../../components/fieldset'
import { Sheet, SheetBody, SheetFooter, SheetPanel, SheetTitle } from '../../components/sheet'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { ControlScope } from '../../primitives/control/context'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { keepFocusOnClosePress } from '../../primitives/focus/focus-press'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { usePanelCloseCheck } from '../../primitives/panel/context'
import { k } from '../../recipes/kata/grid'
import { Stack } from '../../structure/stack'
import { scrollWithin } from '../../utilities/scroll-within'
import { Form, FormSubmit } from '../form'
import type { GridEditingSession } from './context'
import { columnLabel } from './engine/grid-column/label'
import { findRefusal, rowLookup } from './engine/grid-edit/commit'
import type { GridActiveEdit } from './engine/grid-edit/utilities'
import { findEditorControl, isColumnEditable } from './engine/grid-edit/utilities'
import { gridMessages } from './engine/grid-messages'
import { rowName } from './engine/grid-row/cell'
import type { GridEditSource } from './grid-data-types'
import { GridEditInputs } from './grid-edit-inputs'
import { GridOverlayDensity } from './grid-region'
import type { GridColumn } from './types'
import { useGridEditDraft } from './use-grid-edit-draft'

/**
 * What the overlay edits: the cell that a cell-scoped session holds, or a whole
 * open row with `columnId` `null`. @internal
 */
type OverlayTarget = { rowKey: string | number; columnId: string | number | null }

/** The values of the form of the overlay. The fields stage into the session, not the form. @internal */
const NO_VALUES = {}

/**
 * Reads the target of the overlay from the store. An expanded row comes first,
 * and shows whole. The overlay of a form shows nothing else. On a phone, the
 * cell that a session holds comes next. Then `held`, the row that the open
 * overlay shows, stays while it is open, also while it is out of the grid. The
 * last choice is the first open row that `hasRow` finds in the grid. An open key
 * with no row is no target. The snapshot is the store's own cell, or a row key,
 * so a read with no change is the same value. @internal
 */
function readTarget(
	store: GridEditingSession['activeEditStore'],
	shows: 'open' | 'expanded',
	held: string | number | null,
	hasRow: (rowKey: string | number) => boolean,
): GridActiveEdit | string | number | null {
	const expanded = store.expanded()

	if (expanded !== null && store.rows().has(expanded)) return expanded

	if (shows === 'expanded') return null

	const cell = store.get()

	if (cell !== null && store.rows().has(cell.rowKey)) return cell

	if (held !== null && store.rows().has(held)) return held

	return [...store.rows()].find(hasRow) ?? null
}

/** The target that a snapshot of {@link readTarget} names. @internal */
function toTarget(snapshot: GridActiveEdit | string | number | null): OverlayTarget | null {
	if (snapshot === null) return null

	if (typeof snapshot === 'object') return snapshot

	return { rowKey: snapshot, columnId: null }
}

/** Whether two targets name the same row and the same cell. @internal */
function sameTarget(a: OverlayTarget | null, b: OverlayTarget | null): boolean {
	if (a === null || b === null) return a === b

	return a.rowKey === b.rowKey && a.columnId === b.columnId
}

/**
 * The target of the overlay, and the target that it shows. `shown` stays while a
 * save settles and while the overlay slides out, after the session let it go.
 * @internal
 */
function useOverlayTarget<T>(
	store: GridEditingSession['activeEditStore'],
	shows: 'open' | 'expanded',
	findRow: (rowKey: string | number) => T | undefined,
	busy: boolean,
): { target: OverlayTarget | null; shown: OverlayTarget | null } {
	// The row of the target while the overlay has one. It clears as the session
	// lets the row go, so the next target is the first open row again. While a
	// save settles it stays, because a refusal opens the row again.
	const [held, setHeld] = useState<string | number | null>(null)

	const snapshot = useSyncExternalStore(
		store.subscribe,
		() => readTarget(store, shows, held, (rowKey) => findRow(rowKey) !== undefined),
		() => null,
	)

	const target = toTarget(snapshot)

	const [shown, setShown] = useState<OverlayTarget | null>(target)

	if (target !== null && !sameTarget(target, shown)) setShown(target)

	const targetKey = target?.rowKey ?? null

	if (targetKey !== held && !(busy && targetKey === null)) setHeld(targetKey)

	return { target, shown }
}

/**
 * The row that the overlay shows, or `undefined` before the grid has it. A row
 * can leave the grid while the overlay is open, as in a refetch. The overlay
 * then shows the last row that the grid gave for the key. @internal
 */
function useOverlayRow<T>(
	rowKey: string | number | null,
	findRow: (rowKey: string | number) => T | undefined,
): T | undefined {
	const [kept, setKept] = useState<{ rowKey: string | number; row: T } | null>(null)

	if (rowKey === null) return undefined

	const row = findRow(rowKey)

	if (row === undefined) return kept?.rowKey === rowKey ? kept.row : undefined

	if (kept?.rowKey !== rowKey || kept.row !== row) setKept({ rowKey, row })

	return row
}

/** The slots of each overlay. The panels share their slot props. @internal */
const PARTS = {
	drawer: { Title: DrawerTitle, Body: DrawerBody, Footer: DrawerFooter },
	sheet: { Title: SheetTitle, Body: SheetBody, Footer: SheetFooter },
	dialog: { Title: DialogTitle, Body: DialogBody, Footer: DialogFooter },
}

/** Refuses each close of the reader for the panel around it: Escape, a press outside, and a swipe. @internal */
function GridEditOverlayHold() {
	const addCloseCheck = usePanelCloseCheck()

	useLayoutEffect(() => addCloseCheck?.(() => false), [addCloseCheck])

	return null
}

/** Props for {@link GridEditOverlay}. @internal */
type GridEditOverlayProps<T> = {
	/** The overlay to edit in: a drawer from the bottom edge, a sheet from the side, or a dialog in the middle. */
	kind: 'drawer' | 'sheet' | 'dialog'
	/**
	 * The rows that the overlay shows: each open row, as on a phone, or only
	 * the expanded row, as the form on a wider screen.
	 */
	shows: 'open' | 'expanded'
	session: GridEditingSession
	/** The visible columns of the grid, in display order. The overlay shows the editable ones. */
	columns: GridColumn<T>[]
	/** The grid's own rows, which the overlay finds the open row in. */
	source: GridEditSource<T>
	/** Unseats the cursor of the grid, as the overlay opens. */
	clearCursor: () => void
}

/**
 * The overlay that a phone edits in ({@link GridEditableOptions.overlay}), and
 * the form of an expanded row ({@link GridRowActionsContext.expand}). It shows
 * the editors of the expanded row, of the open row, or of the one cell that a
 * cell-scoped session holds, with Cancel and Save. The editors stage into the session as the
 * editors in the table do. Save ends the session as Enter does, and Cancel,
 * Escape, a press outside the overlay, and a swipe down on the drawer end it as
 * Escape does.
 *
 * Save holds the overlay open, with its spinner, until the commit settles. The
 * reader cannot close it in that time, and a swipe springs back. An
 * async commit that the consumer refuses opens the row again with its errors.
 * An overlay of one cell moves the session back onto the refused cell. A form
 * expands its row again. The fields stay mounted, so the focus stays in the
 * field that has it. A row that leaves the grid stays in the overlay until the
 * overlay closes. A consumer that declines the exit keeps the
 * overlay open, and Save settles with nothing committed. While a
 * {@link GridColumn.validate} refuses a changed value, Save commits nothing.
 * It moves the focus to the first refused field, which shows why, as a
 * refused submit of a `Form` does. A value that the reader did not change does
 * not block Save, as on Enter.
 *
 * @remarks The overlay is a sibling of the table in the React tree, so its keys
 * and focus moves do not reach the key surface of the table.
 *
 * @internal
 */
export function GridEditOverlay<T>({
	kind,
	shows,
	session,
	columns,
	source,
	clearCursor,
}: GridEditOverlayProps<T>) {
	const intl = useIntl()

	const {
		activeEditStore: store,
		readDraft,
		endSession,
		saveSession,
		resumeCell,
		expandRow,
		collapseRow,
		showOverlay,
		focusTarget,
	} = session

	// The element that focus returns to as the overlay closes. The session names
	// it as Save or Cancel ends the row, so focus does not return to an element
	// that had the focus before, in this grid or another.
	const returnRef = useRef<HTMLElement | null>(null)

	// The editor of the field that an entry named, which the overlay focuses as
	// it opens. Without it, the overlay focuses its dialog.
	const initialFocusRef = useRef<HTMLElement | null>(null)

	// The stack of the fields, in the order of `fields`. A refused Save finds
	// the field of the refused column in it.
	const fieldsRef = useRef<HTMLDivElement>(null)

	const findRow = rowLookup(source)

	// Whether a save waits for its commit.
	const [busy, setBusy] = useState(false)

	const { target, shown } = useOverlayTarget(store, shows, findRow, busy)

	// Whether the overlay has finished opening. The panel reports it once per
	// arrival through its `onOpenComplete`.
	const [landed, setLanded] = useState(false)

	const open = target !== null || busy

	const shownKey = shown?.rowKey ?? null

	// The row actions of the shown row change once the overlay is up. A close
	// clears the row, and the next arrival names it again.
	useEffect(() => {
		showOverlay(open && landed ? shownKey : null)
	}, [open, landed, shownKey, showOverlay])

	if (!open && landed) setLanded(false)

	// Whether the overlay was open at the last commit. The expanded row clears
	// as the overlay closes, and not before it opens: a controlled `rows` opens
	// the row a render after the expand.
	const wasOpenRef = useRef(false)

	// The overlay holds the edit, so the grid shows no active cell under it. As
	// the overlay closes, focus returns to the control that opened it with no
	// cell left active, or to the edited cell with the cursor on it.
	//
	// A save puts the cursor on the edited cell, for the focus that returns. When
	// the overlay is still open as the save settles, the cursor clears again.
	useEffect(() => {
		if (open && !busy) clearCursor()
	}, [open, busy, clearCursor])

	useEffect(() => {
		if (open) wasOpenRef.current = true
		else if (wasOpenRef.current) {
			wasOpenRef.current = false

			initialFocusRef.current = null

			collapseRow()
		}
	}, [open, collapseRow])

	const row = useOverlayRow(shown?.rowKey ?? null, findRow)

	const fields =
		shown === null || row === undefined
			? []
			: columns.filter(
					(column) =>
						isColumnEditable(column) && (shown.columnId === null || column.id === shown.columnId),
				)

	if (shown === null || row === undefined) return null

	function save() {
		if (shown === null || row === undefined) return

		const { rowKey, columnId } = shown

		// A staged value that `validate` refuses blocks the save, as Enter in the
		// table does (see `holdsSave`), and the focus moves to its field. A field
		// that the reader did not change does not block it. The drafts are read
		// now, because a field stages its value without a render of the overlay.
		const staged = fields.flatMap((column) => {
			const draft = readDraft(rowKey, column.id)

			return draft?.status === 'staged' ? [[column.id, draft] as const] : []
		})

		const refusal = findRefusal(source, rowKey, staged)

		if (refusal) {
			focusField(refusal.columnId)

			return
		}

		returnRef.current = focusTarget(rowKey)

		const expanded = store.expanded() === rowKey

		setBusy(true)

		return saveSession(rowKey)
			.then(() => {
				// The session let go of a refused cell. A form expands its row again,
				// and an overlay of one cell moves the session back onto the cell. The
				// overlay then shows the error.
				const refused = fields.some((column) => readDraft(rowKey, column.id)?.error !== undefined)

				if (expanded) {
					if (refused && !store.rows().has(rowKey)) expandRow(rowKey)
				} else if (columnId !== null && refused) resumeCell(rowKey, columnId)
			})
			.finally(() => setBusy(false))
	}

	// Moves the focus to the editor of the field of `columnId`, as a refused
	// submit of a `Form` does. The focus does not scroll the page: on iOS, a
	// scroll moves the page under the overlay (`useInitialFocus`). Only the
	// body of the overlay scrolls the field into view.
	function focusField(columnId: string | number) {
		const index = fields.findIndex((column) => column.id === columnId)

		const host = fieldsRef.current?.children[index]

		if (!(host instanceof HTMLElement)) return

		focusFromInput(findEditorControl(host), { preventScroll: true })

		scrollWithin(host)
	}

	function discard() {
		if (shown === null) return

		returnRef.current = focusTarget(shown.rowKey)

		endSession(shown.rowKey, 'discard')
	}

	const name = rowName(intl, source.rowLabel?.(row), shown.rowKey)

	const only = shown.columnId === null ? undefined : fields[0]

	const title = intl.formatMessage(gridMessages.editCell, {
		cell: only
			? intl.formatMessage(gridMessages.cellOfRow, { column: columnLabel(only), row: name })
			: name,
	})

	const { Title, Body, Footer } = PARTS[kind]

	const content = (
		<Form defaultValues={NO_VALUES} onSubmit={save}>
			{busy && <GridEditOverlayHold />}

			<Title>{title}</Title>

			<Body>
				<Stack ref={fieldsRef} gap="lg">
					{fields.map((column) => (
						<GridEditOverlayField
							key={`${String(shown.rowKey)}:${String(column.id)}`}
							session={session}
							rowKey={shown.rowKey}
							row={row}
							column={column}
							openedRef={wasOpenRef}
							focusRef={initialFocusRef}
						/>
					))}
				</Stack>
			</Body>

			<Footer>
				<Button
					type="button"
					variant="outline"
					disabled={busy}
					onClick={discard}
					onMouseDown={keepFocusOnClosePress}
				>
					{intl.formatMessage(intlMessages.cancel)}
				</Button>

				<FormSubmit color="blue">{intl.formatMessage(intlMessages.save)}</FormSubmit>
			</Footer>
		</Form>
	)

	const onOpenChange = (next: boolean) => {
		if (!next) discard()
	}

	return (
		<GridOverlayDensity>
			<GridEditOverlayPanel
				kind={kind}
				open={open}
				onOpenChange={onOpenChange}
				aria-label={title}
				initialFocus={initialFocusRef}
				returnFocusTo={returnRef}
				onOpenComplete={() => setLanded(true)}
			>
				{content}
			</GridEditOverlayPanel>
		</GridOverlayDensity>
	)
}

/** Props for {@link GridEditOverlayPanel}. @internal */
type GridEditOverlayPanelProps = {
	kind: 'drawer' | 'sheet' | 'dialog'
	open: boolean
	onOpenChange: (open: boolean) => void
	'aria-label': string
	initialFocus: RefObject<HTMLElement | null>
	returnFocusTo: RefObject<HTMLElement | null>
	onOpenComplete: () => void
	children: ReactNode
}

/**
 * The panel of a {@link GridEditOverlay}: a drawer from the bottom edge, a
 * sheet from the side, or a dialog in the middle. The drawer and the dialog
 * travel to the height of the form.
 *
 * @internal
 */
function GridEditOverlayPanel({ kind, open, onOpenChange, ...panel }: GridEditOverlayPanelProps) {
	switch (kind) {
		case 'drawer':
			return (
				<Drawer open={open} onOpenChange={onOpenChange}>
					<DrawerPanel height="fit" {...panel} />
				</Drawer>
			)
		case 'dialog':
			return (
				<Dialog open={open} onOpenChange={onOpenChange}>
					<DialogPanel height="fit" {...panel} />
				</Dialog>
			)
		case 'sheet':
			return (
				<Sheet open={open} onOpenChange={onOpenChange}>
					<SheetPanel {...panel} />
				</Sheet>
			)
	}
}

/** Props for {@link GridEditOverlayField}. @internal */
type GridEditOverlayFieldProps<T> = {
	session: GridEditingSession
	rowKey: string | number
	row: T
	column: GridColumn<T>
	/** Whether the overlay was open before this commit. */
	openedRef: RefObject<boolean>
	/** Takes the editor of the field as an entry names it, for the initial focus of the overlay. */
	focusRef: RefObject<HTMLElement | null>
}

/**
 * One field of {@link GridEditOverlay}: the label of the column, its editor, and
 * the message of a value that {@link GridColumn.validate} or the consumer
 * refuses. The editor is the column's {@link GridColumn.editCell} slot, or the
 * one that the grid infers, as in the table. It shows the typed entry, else the
 * staged draft, else the value of the row, and stages each change. While a
 * commit of the cell is in flight, the field is busy and read-only, because the
 * session takes no write to that cell.
 *
 * @internal
 */
function GridEditOverlayField<T>({
	session,
	rowKey,
	row,
	column,
	openedRef,
	focusRef,
}: GridEditOverlayFieldProps<T>) {
	const { stageDraft, unstageDraft, readDraft, entrySeed, claimFocus } = session

	const { draft, kind, pending, refused, update, cancel } = useGridEditDraft({
		rowKey,
		row,
		column,
		readEntry: () => entrySeed(rowKey, column.id),
		stageDraft,
		unstageDraft,
		readDraft,
	})

	const hostRef = useRef<HTMLDivElement>(null)

	// Whether the field was in the document before this commit.
	const mountedRef = useRef(false)

	// The cell that an entry named takes focus, and is the initial focus of
	// the overlay. Each later run drops nothing. The focus does not scroll: on
	// iOS, a scroll moves the page under the overlay (`useInitialFocus`). A form
	// that a refusal expands again is open with its fields, so its focus does not
	// move.
	useEffect(() => {
		const stays = openedRef.current && mountedRef.current

		mountedRef.current = true

		if (!claimFocus(rowKey, column.id) || stays) return

		const editor = findEditorControl(hostRef.current)

		if (!editor) return

		focusRef.current = editor

		focusFromInput(editor, { preventScroll: true })
	})

	const label = columnLabel(column)

	const invalid = column.validate?.(draft, row) ?? null

	const error = invalid ?? refused ?? null

	const errorId = useId()

	// Save commits the overlay, so a final value only stages.
	const commit = (next: unknown) => {
		if (next !== undefined) update(next)
	}

	return (
		<ControlScope locked={pending} root={hostRef}>
			<Field
				ref={hostRef}
				data-slot="grid-edit-overlay-field"
				aria-busy={ariaAttr(pending)}
				className={cn(pending && k.edit.pending)}
				severity={error ? 'error' : undefined}
			>
				<Label>{label}</Label>

				<GridEditInputs
					kind={kind}
					editCell={column.editCell}
					row={row}
					draft={draft}
					onValueChange={update}
					commit={commit}
					cancel={cancel}
					ariaLabel={label}
					error={error}
					errorId={errorId}
					required={column.required}
					managed
				/>

				{error && <Message id={errorId}>{error}</Message>}
			</Field>
		</ControlScope>
	)
}
