import { describe, expect, it, onTestFinished, vi } from 'vitest'
import {
	claimEscape,
	isPressTarget,
	registerLayer,
	takeLayerOrder,
} from '../../utilities/layer-stack'
import { attach } from '../helpers'
import { scrollbarPress } from '../helpers/scrollbar-press'

// The stack is module-level state. Each registration unregisters when its case
// finishes, so a leaked layer can't corrupt a later shuffled test: the unit
// project runs `isolate: false`, so nothing resets this module, not per test,
// and not per file either.

/** Each Escape press that reached a layer, by the name of the layer. */
let escapes: string[] = []

function open(name: string, { order, transient }: { order?: number; transient?: boolean } = {}) {
	const unregister = registerLayer({ transient, onEscape: () => escapes.push(name) }, order)

	onTestFinished(() => {
		unregister()

		escapes = []
	})

	return unregister
}

function press(init: KeyboardEventInit = {}, target: EventTarget = document) {
	const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, ...init })

	target.dispatchEvent(event)

	return event
}

describe('layer stack', () => {
	it('routes Escape to the layer that opened last', () => {
		open('outer')

		open('inner')

		press()

		expect(escapes).toEqual(['inner'])
	})

	it('gives the top back to the layer below once the top unregisters', () => {
		open('outer')

		const inner = open('inner')

		inner()

		press()

		expect(escapes).toEqual(['outer'])
	})

	it('is a no-op when a layer unregisters twice, leaving the rest intact', () => {
		open('outer')

		const inner = open('inner')

		inner()

		inner()

		press()

		expect(escapes).toEqual(['outer'])
	})

	it('stacks by open order, not by registration order', () => {
		const parentOrder = takeLayerOrder()

		const childOrder = takeLayerOrder()

		open('child', { order: childOrder })

		const parent = open('parent', { order: parentOrder })

		press()

		parent()

		press()

		expect(escapes).toEqual(['child', 'child'])
	})

	it('never sorts an ordered layer below a layer with no order', () => {
		const earlier = takeLayerOrder()

		open('plain')

		const ordered = open('ordered', { order: earlier })

		press()

		ordered()

		press()

		expect(escapes).toEqual(['ordered', 'plain'])
	})

	it('sorts an ordered layer below later ordered layers', () => {
		const earlier = takeLayerOrder()

		open('later', { order: takeLayerOrder() })

		open('earlier', { order: earlier })

		press()

		expect(escapes).toEqual(['later'])
	})

	it('closes a transient layer on each press, and the top layer still gets it', () => {
		open('dialog')

		open('tooltip', { transient: true })

		press()

		expect(escapes).toEqual(['dialog', 'tooltip'])
	})

	it('closes a transient layer when the top layer throws, and throws the error again in a microtask', () => {
		const microtask = vi.spyOn(globalThis, 'queueMicrotask').mockImplementation(() => {})

		const unregister = registerLayer({
			onEscape: () => {
				throw new Error('boom')
			},
		})

		onTestFinished(unregister)

		open('tooltip', { transient: true })

		press()

		expect(escapes).toEqual(['tooltip'])

		expect(microtask).toHaveBeenCalledTimes(1)
	})

	it('ignores a key other than Escape, and a press that a consumer prevented', () => {
		open('dialog')

		press({ key: 'Enter' })

		const prevented = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })

		prevented.preventDefault()

		document.dispatchEvent(prevented)

		expect(escapes).toEqual([])
	})

	// An IME uses Escape to cancel a composition. The key belongs to the textbox,
	// so no layer closes on it. The key that starts a composition reports
	// `keyCode` 229 before `isComposing` becomes true, so both signals count.
	it.each<[string, KeyboardEventInit]>([
		['isComposing', { isComposing: true }],
		['keyCode 229', { keyCode: 229 }],
	])('ignores an Escape that an IME composes (%s)', (_, init) => {
		open('dialog')

		open('tooltip', { transient: true })

		press(init)

		expect(escapes).toEqual([])
	})

	it.each<[string, KeyboardEventInit]>([
		['Ctrl', { ctrlKey: true }],
		['Meta', { metaKey: true }],
		['Alt', { altKey: true }],
	])('leaves an Escape with %s to the browser', (_, init) => {
		open('dialog')

		open('tooltip', { transient: true })

		press(init)

		expect(escapes).toEqual([])
	})
})

describe('claimEscape', () => {
	function claim(withListener = true) {
		const view = new EventTarget()

		let cancels = 0

		const release = claimEscape(
			withListener ? { view: view as Window, onEscape: () => (cancels += 1) } : undefined,
		)

		onTestFinished(release)

		return { view, release, cancels: () => cancels }
	}

	it('holds the top of the stack until the release', () => {
		open('surface')

		const { release } = claim(false)

		press()

		expect(escapes).toEqual([])

		release()

		press()

		expect(escapes).toEqual(['surface'])
	})

	it('cancels on Escape, and marks the press as taken', () => {
		const { view, cancels } = claim()

		expect(press({ key: 'Enter' }, view).defaultPrevented).toBe(false)

		expect(press({}, view).defaultPrevented).toBe(true)

		expect(cancels()).toBe(1)
	})

	it('lets the press go while a later layer is on top', () => {
		const { view, cancels } = claim()

		open('menu')

		expect(press({}, view).defaultPrevented).toBe(false)

		expect(cancels()).toBe(0)
	})

	it('stays on top under a transient layer', () => {
		const { view, cancels } = claim()

		open('tooltip', { transient: true })

		expect(press({}, view).defaultPrevented).toBe(true)

		expect(cancels()).toBe(1)
	})

	it('stops listening after the release, and a second release does nothing', () => {
		open('surface')

		const { view, release, cancels } = claim()

		release()

		release()

		expect(press({}, view).defaultPrevented).toBe(false)

		expect(cancels()).toBe(0)

		press()

		expect(escapes).toEqual(['surface'])
	})
})

describe('outside press', () => {
	/** Each outside press that reached a surface, by the name of the surface. */
	let presses: string[] = []

	/** Opens a surface with an attached element as its boundary. */
	function surface(name: string, { transient }: { transient?: boolean } = {}) {
		const element = attach(document.createElement('div'))

		const unregister = registerLayer({
			transient,
			node: () => element,
			onOutsidePress: () => presses.push(name),
		})

		onTestFinished(() => {
			unregister()

			presses = []
		})

		return element
	}

	function pointerDown(target: EventTarget = document.body) {
		target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
	}

	it('closes only the top surface on a press outside each surface', () => {
		surface('dialog')

		surface('menu')

		pointerDown()

		expect(presses).toEqual(['menu'])
	})

	it('goes on to the surface below when the top surface holds the press', () => {
		surface('sheet')

		const popover = surface('popover')

		pointerDown(popover)

		expect(presses).toEqual(['sheet'])
	})

	it('goes past a layer with no outside press or no element', () => {
		surface('sheet')

		const unregisterModal = registerLayer({ node: () => attach(document.createElement('div')) })

		onTestFinished(unregisterModal)

		const unregisterEmpty = registerLayer({
			node: () => null,
			onOutsidePress: () => presses.push('empty'),
		})

		onTestFinished(unregisterEmpty)

		pointerDown()

		expect(presses).toEqual(['sheet'])
	})

	it('closes a transient surface on each press outside it', () => {
		surface('dialog')

		const tooltip = surface('tooltip', { transient: true })

		pointerDown()

		pointerDown(tooltip)

		expect(presses).toEqual(['dialog', 'tooltip', 'dialog'])
	})

	it('does not close on a press on a scrollbar outside the surface', () => {
		surface('sheet')

		const scroller = attach(document.createElement('div'))

		scroller.dispatchEvent(scrollbarPress(scroller))

		expect(presses).toEqual([])
	})

	it('stops each press in a modal layer, and lets a press outside it go on', () => {
		surface('sheet')

		const modalElement = attach(document.createElement('div'))

		const modal = { modal: true, node: () => modalElement }

		const unregister = registerLayer(modal)

		onTestFinished(unregister)

		const press = new PointerEvent('pointerdown', { bubbles: true })

		modalElement.dispatchEvent(press)

		expect(isPressTarget(modal, press)).toBe(true)

		pointerDown()

		expect(presses).toEqual(['sheet'])
	})

	it('gives a press to a modal layer past a layer that does not close on it, and not past one that does', () => {
		const modalElement = attach(document.createElement('div'))

		const modal = { modal: true, node: () => modalElement }

		const unregister = registerLayer(modal)

		onTestFinished(unregister)

		const unregisterSheet = registerLayer({ node: () => attach(document.createElement('div')) })

		onTestFinished(unregisterSheet)

		const first = new PointerEvent('pointerdown', { bubbles: true })

		modalElement.dispatchEvent(first)

		expect(isPressTarget(modal, first)).toBe(true)

		surface('menu')

		const second = new PointerEvent('pointerdown', { bubbles: true })

		modalElement.dispatchEvent(second)

		expect(isPressTarget(modal, second)).toBe(false)

		expect(presses).toEqual(['menu'])
	})
})
