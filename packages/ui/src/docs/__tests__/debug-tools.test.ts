import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { registerLayer } from '../../utilities/layer-stack.ts'
import { describeTarget, readCaller, watchCalls } from '../debug/calls.ts'
import { keepDebug, readDebugFlag } from '../debug/debug.ts'
import { forgetEntryPosition } from '../debug/tools.ts'
import { formatViewport, watchViewport } from '../debug/viewport.ts'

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
	it('is on only while the address holds `?debug` or `?debug=true`', () => {
		expect(readDebugFlag('')).toBe(false)

		expect(readDebugFlag('?page=2')).toBe(false)

		expect(readDebugFlag('?debug')).toBe(true)

		expect(readDebugFlag('?debug=true')).toBe(true)

		expect(readDebugFlag('?debug=false')).toBe(false)
	})
})

describe('keepDebug', () => {
	it('adds `?debug` to a page while the address holds it, before the hash', () => {
		expect(keepDebug('/tabs', '?debug')).toBe('/tabs?debug')

		expect(keepDebug('/tabs#controlled', '?debug=true')).toBe('/tabs?debug=true#controlled')

		expect(keepDebug('sorting?page=2', '?debug')).toBe('sorting?page=2&debug')
	})

	it('keeps the search of the address for a hash alone', () => {
		expect(keepDebug('#controlled', '?debug=true')).toBe('?debug=true#controlled')
	})

	it('leaves a target with no flag in the address, and a target with the flag', () => {
		expect(keepDebug('/tabs', '')).toBe('/tabs')

		expect(keepDebug('#controlled', '')).toBe('#controlled')

		expect(keepDebug('/tabs?debug', '?debug')).toBe('/tabs?debug')
	})
})

describe('watchCalls', () => {
	it('writes each call that scrolls or moves the focus with its target and its caller, then calls the method', () => {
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

		button.blur()

		expect(debug.mock.calls.at(-1)?.[0]).toMatch(/^\[calls\] blur button "Save" from /)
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

describe('watchViewport', () => {
	it('writes one reading when an overlay opens, and one when the last open overlay closes', () => {
		const debug = vi.spyOn(console, 'debug').mockImplementation(() => {})

		onTestFinished(watchViewport())

		const causes = () =>
			debug.mock.calls
				.map(([line]) => /^\[viewport\] (overlay \w+)/.exec(String(line))?.[1])
				.filter(Boolean)

		const closeOuter = registerLayer({ node: () => null })

		const closeInner = registerLayer({ node: () => null })

		onTestFinished(closeOuter)

		onTestFinished(closeInner)

		closeInner()

		expect(causes()).toEqual(['overlay opens', 'overlay opens'])

		closeOuter()

		expect(causes()).toEqual(['overlay opens', 'overlay opens', 'overlay closes'])
	})
})

describe('forgetEntryPosition', () => {
	it('drops the stored position of the Eruda button, and turns off its memory', () => {
		localStorage.setItem('eruda-entry-button', '{"rememberPos":true,"pos":{"x":335,"y":538}}')

		onTestFinished(() => localStorage.removeItem('eruda-entry-button'))

		forgetEntryPosition()

		expect(JSON.parse(localStorage.getItem('eruda-entry-button') ?? '')).toEqual({
			rememberPos: false,
		})
	})
})
