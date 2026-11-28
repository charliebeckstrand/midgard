import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { describeTarget, readCaller, watchCalls } from '../debug/calls.ts'
import { readDebugFlag } from '../debug/debug.ts'
import { formatViewport } from '../debug/viewport.ts'

/** A `sessionStorage` in memory. */
function memoryStorage() {
	const items = new Map<string, string>()

	return {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		removeItem: (key: string) => void items.delete(key),
	}
}

describe('readCaller', () => {
	it('drops the frame of the patch from a V8 stack and from a WebKit stack', () => {
		expect(
			readCaller(
				'Error\n    at patch (https://a.test/calls.ts:1:1)\n    at giveBack (https://a.test/x.ts:2:3)',
			),
		).toEqual(['giveBack (x.ts:2:3)'])

		expect(readCaller('@https://a.test/calls.ts:1:1\ngiveBack@https://a.test/x.ts:2:3')).toEqual([
			'giveBack@x.ts:2:3',
		])
	})
})

describe('readDebugFlag', () => {
	it('is off with no flag, and `?debug` turns it on for the tab', () => {
		const storage = memoryStorage()

		expect(readDebugFlag('', storage)).toBe(false)

		expect(readDebugFlag('?debug', storage)).toBe(true)

		expect(readDebugFlag('?page=2', storage)).toBe(true)
	})

	it('turns off with `?debug=off`', () => {
		const storage = memoryStorage()

		readDebugFlag('?debug', storage)

		expect(readDebugFlag('?debug=off', storage)).toBe(false)

		expect(readDebugFlag('', storage)).toBe(false)
	})

	it('follows the address alone where the storage throws', () => {
		const storage = {
			getItem: () => {
				throw new Error('denied')
			},
			setItem: () => {
				throw new Error('denied')
			},
			removeItem: () => {
				throw new Error('denied')
			},
		}

		expect(readDebugFlag('?debug', storage)).toBe(true)

		expect(readDebugFlag('', storage)).toBe(false)
	})
})

describe('watchCalls', () => {
	it('writes each focus and scroll call with its target and its caller, then calls the method', () => {
		const debug = vi.spyOn(console, 'debug').mockImplementation(() => {})

		const button = document.body.appendChild(document.createElement('button'))

		button.textContent = 'Save'

		onTestFinished(() => button.remove())

		onTestFinished(watchCalls())

		button.focus()

		expect(document.activeElement).toBe(button)

		const [line] = debug.mock.calls.at(-1) ?? []

		expect(line).toMatch(/^\[calls\] focus button "Save" from /)

		expect(line).toContain('debug-tools.test.ts')
	})

	it('puts the methods back when it stops', () => {
		const focus = HTMLElement.prototype.focus

		const stop = watchCalls()

		expect(HTMLElement.prototype.focus).not.toBe(focus)

		stop()

		expect(HTMLElement.prototype.focus).toBe(focus)
	})
})

describe('describeTarget', () => {
	it('names a control by its label or its short text, and a region by its tag and its slot', () => {
		const region = document.createElement('div')

		region.setAttribute('data-slot', 'sidebar-body')

		region.textContent = 'Components Accordion Address input Alert Aspect ratio Avatar'

		const close = document.createElement('button')

		close.setAttribute('aria-label', 'Close')

		expect(describeTarget(region)).toBe('div[sidebar-body]')

		expect(describeTarget(close)).toBe('button "Close"')

		expect(describeTarget(window)).toBe('window')
	})
})

describe('formatViewport', () => {
	it('writes each height on one line', () => {
		expect(
			formatViewport({
				window: 664,
				visual: { height: 664, offsetTop: 0 },
				svh: 664,
				dvh: 745,
				lvh: 745,
				safe: { top: 47, bottom: 34 },
			}),
		).toBe('window 664 visual 664+0 svh 664 dvh 745 lvh 745 safe 47/34')
	})
})
