import { afterEach, describe, expect, it, vi } from 'vitest'
import { __resetPress, afterPress } from '../../utilities/after-press'
import { fireEvent } from '../helpers'

afterEach(__resetPress)

const { body } = document

describe('afterPress', () => {
	it('runs now with no press down', () => {
		const run = vi.fn()

		afterPress(run)

		fireEvent.pointerDown(body)

		fireEvent.mouseUp(body)

		afterPress(run)

		expect(run).toHaveBeenCalledTimes(2)
	})

	it.each([
		['release', () => fireEvent.mouseUp(body)],
		['click, when a handler prevents the pointerdown', () => fireEvent.click(body)],
		['start of a scroll or a native drag', () => fireEvent.pointerCancel(body)],
		['next key, when the press got no end', () => fireEvent.keyDown(body)],
	])('waits for the %s, and runs once in order', (_, end) => {
		const runs: string[] = []

		fireEvent.pointerDown(body)

		afterPress(() => runs.push('first'))

		afterPress(() => runs.push('second'))

		// The lift of a tap and the repeat of a held Ctrl do not end the press.
		fireEvent.pointerUp(body)

		fireEvent.keyDown(body, { key: 'Control', repeat: true })

		expect(runs).toEqual([])

		end()

		fireEvent.mouseUp(body)

		expect(runs).toEqual(['first', 'second'])
	})

	it('waits for the end of the next press when a press got no end', () => {
		const run = vi.fn()

		fireEvent.pointerDown(body)

		afterPress(run)

		fireEvent.pointerDown(body)

		expect(run).not.toHaveBeenCalled()

		fireEvent.mouseUp(body)

		expect(run).toHaveBeenCalledOnce()
	})
})
