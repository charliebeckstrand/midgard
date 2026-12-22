// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createEditSession } from '../../modules/grid/engine/grid-edit/session'

const at = (rowKey: number, columnId = 'name') => ({ rowKey, columnId })

/**
 * The edit session of a grid: the one mirror of the cell and the rows, and the
 * owner of the state that the events of a session share.
 */
describe('createEditSession', () => {
	it('notifies once for a set of editable rows built again with the same keys', () => {
		const session = createEditSession(null)

		const listener = vi.fn()

		session.subscribe(listener)

		session.commit({ cell: null, rows: new Set([1, 2]), newRowOpen: false })

		session.commit({ cell: null, rows: new Set([2, 1]), newRowOpen: false })

		expect(listener).toHaveBeenCalledTimes(1)

		expect(session.rows()).toEqual(new Set([2, 1]))

		session.commit({ cell: null, rows: new Set([1]), newRowOpen: false })

		expect(listener).toHaveBeenCalledTimes(2)
	})

	it('notifies for a move only when it names another cell', () => {
		const session = createEditSession(null)

		const listener = vi.fn()

		session.subscribe(listener)

		session.move(at(1))

		session.move(at(1))

		session.commit({ cell: at(1), rows: new Set(), newRowOpen: false })

		expect(listener).toHaveBeenCalledTimes(1)
	})

	it('keeps the event-time cell and rows of the last commit while a render seats others', () => {
		const session = createEditSession(null)

		session.commit({ cell: at(1), rows: new Set([1]), newRowOpen: false })

		session.seat(null, new Set())

		expect(session.get()).toBeNull()

		expect(session.rows()).toEqual(new Set())

		expect(session.cell()).toEqual(at(1))

		expect(session.openRows()).toEqual(new Set([1]))

		expect(session.isOpen(1, 'name')).toBe(true)
	})

	it('moves the event-time cell with an uncontrolled move', () => {
		const session = createEditSession(null)

		session.commit({ cell: at(1), rows: new Set([1, 2]), newRowOpen: false })

		session.move(at(2))

		expect(session.cell()).toEqual(at(2))

		expect(session.get()).toEqual(at(2))
	})

	it('reads the cell that a request asks for until the binding takes it', () => {
		const session = createEditSession(null)

		session.commit({ cell: at(1), rows: new Set([1, 2]), newRowOpen: false })

		session.ask(at(2))

		expect(session.cell()).toEqual(at(2))

		expect(session.get()).toEqual(at(1))

		expect(session.isOpen(2, 'name')).toBe(true)

		expect(session.isOpen(1, 'name')).toBe(true)

		expect(session.isOpen(1, 'other')).toBe(true)

		const request = session.takeRequest()

		expect(request?.to).toEqual(at(2))

		expect(session.cell()).toEqual(at(1))

		expect(session.asking()).toBe(false)
	})

	it('adds a second ask to the first, with the exit and the discard of the held cell', () => {
		const session = createEditSession(null)

		session.commit({ cell: at(1), rows: new Set([1]), newRowOpen: false })

		session.ask(null, { rowKey: 1, closes: true, discard: true, reseat: true })

		session.ask(at(2))

		session.blurOnSettle()

		expect(session.takeRequest()).toEqual({
			to: at(2),
			endRows: new Set([1]),
			discard: at(1),
			blur: true,
			widen: false,
			land: null,
		})
	})

	it('marks a widen only on an open request', () => {
		const session = createEditSession(null)

		session.widen()

		expect(session.takeRequest()).toBeNull()

		session.ask(null)

		session.widen()

		expect(session.takeRequest()?.widen).toBe(true)
	})

	it('forgets a grid close once its row leaves the swept set, and keeps one that has not landed', () => {
		const session = createEditSession(null)

		session.sweep({ rows: new Set([1, 2]), cell: null })

		session.markClosed(1)

		session.markClosed(2)

		session.sweep({ rows: new Set([2]), cell: null })

		expect(session.closed()).toEqual(new Set([2]))
	})

	it('forgets a grid close that a commit declines, and keeps the close of a row that left', () => {
		const session = createEditSession(null)

		session.commit({ cell: null, rows: new Set([1, 2]), newRowOpen: false })

		session.markClosed(1)

		session.markClosed(2)

		session.commit({ cell: null, rows: new Set([2]), newRowOpen: false })

		expect(session.closed()).toEqual(new Set([1]))
	})

	it('lets go of the held row as the consumer closes it, and borrows it for a cell that reads again', () => {
		const session = createEditSession({ rowKey: 1, acquired: true })

		session.commit({ cell: at(1), rows: new Set([1]), newRowOpen: false })

		session.commit({ cell: null, rows: new Set(), newRowOpen: false })

		expect(session.sessionRow()).toBeNull()

		session.commit({ cell: at(1), rows: new Set([1]), newRowOpen: false })

		expect(session.sessionRow()).toEqual({ rowKey: 1, acquired: false })
	})

	it('holds a row that it opened before when the row that it holds leaves', () => {
		const session = createEditSession({ rowKey: 1, acquired: true })

		session.commit({ cell: null, rows: new Set([1]), newRowOpen: false })

		// The consumer declines row 2.
		session.holdRow({ rowKey: 2, acquired: true })

		session.commit({ cell: null, rows: new Set([1]), newRowOpen: false })

		expect(session.sessionRow()).toEqual({ rowKey: 1, acquired: true })

		expect(session.acquiredRows()).toEqual(new Set([1]))
	})

	it('releases the held row only when it is the named row', () => {
		const session = createEditSession({ rowKey: 1, acquired: true })

		session.releaseRow(2)

		expect(session.sessionRow()).toEqual({ rowKey: 1, acquired: true })

		session.releaseRow(1)

		expect(session.sessionRow()).toBeNull()
	})

	it('gives the await mark once', () => {
		const session = createEditSession(null)

		session.awaitRow(true)

		expect(session.takeAwait()).toBe(true)

		expect(session.takeAwait()).toBe(false)
	})

	it('keeps the seed of an entry on its cell, and drops it with the focus intent', () => {
		const session = createEditSession(null)

		session.intend(at(1), 'x')

		expect(session.entrySeed(1, 'name')).toBe('x')

		expect(session.entrySeed(1, 'other')).toBeUndefined()

		expect(session.hasEntry(1, 'name')).toBe(true)

		expect(session.focusIntent()).toEqual(at(1))

		session.dropIntents()

		expect(session.hasEntry(1, 'name')).toBe(false)

		expect(session.focusIntent()).toBeNull()
	})

	it('keeps the origins in step with the rows', () => {
		const session = createEditSession(null)

		const place = {} as Element

		session.setOrigin(1, { cell: at(1) })

		session.syncOrigins(new Set([2]), place)

		expect(session.origin(1)).toBeUndefined()

		expect(session.origin(2)).toEqual({ element: place })

		session.syncOrigins(new Set([2, 3]), null)

		expect(session.origin(3)).toBeUndefined()
	})
})
