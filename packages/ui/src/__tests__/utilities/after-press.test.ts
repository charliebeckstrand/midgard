import { afterEach, describe, expect, it, vi } from 'vitest'
import { __resetPress, afterPress } from '../../utilities/after-press'
import { fireEvent } from '../helpers'

afterEach(__resetPress)

describe('afterPress', () => {
	it('runs now with no press down', () => {
		const run = vi.fn()

		afterPress(run)

		fireEvent.mouseDown(document.body)

		fireEvent.mouseUp(document.body)

		afterPress(run)

		expect(run).toHaveBeenCalledTimes(2)
	})

	it.each([
		['release', () => fireEvent.mouseUp(document.body)],
		['start of a native drag', () => fireEvent.pointerCancel(document.body)],
		['next press, when the press got no release', () => fireEvent.mouseDown(document.body)],
		['next key, when the press got no release', () => fireEvent.keyDown(document.body)],
	])('waits for the %s, and runs once in order', (_, end) => {
		const runs: string[] = []

		fireEvent.mouseDown(document.body)

		afterPress(() => runs.push('first'))

		afterPress(() => runs.push('second'))

		expect(runs).toEqual([])

		end()

		fireEvent.mouseUp(document.body)

		expect(runs).toEqual(['first', 'second'])
	})
})
