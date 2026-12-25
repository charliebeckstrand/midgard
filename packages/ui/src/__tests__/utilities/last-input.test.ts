import { afterEach, describe, expect, it } from 'vitest'
import {
	__resetLastInput,
	lastInput,
	lastInputEvent,
	lastInputIsPointer,
	lastKeyTarget,
	lastPressWithin,
} from '../../utilities/last-input'

afterEach(__resetLastInput)

describe('lastInput', () => {
	it('is null before the first input', () => {
		expect(lastInput()).toBeNull()
	})

	it('records the pointer type of a press, and a key press as keyboard', () => {
		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }),
		)

		expect(lastInput()).toBe('touch')

		document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }))

		expect(lastInput()).toBe('keyboard')
	})

	it('records an input that a handler stops, because it listens in the capture phase', () => {
		const stop = (event: Event) => event.stopPropagation()

		document.body.addEventListener('pointerdown', stop)

		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'pen' }),
		)

		document.body.removeEventListener('pointerdown', stop)

		expect(lastInput()).toBe('pen')
	})
})

describe('lastInputIsPointer', () => {
	it.each(['mouse', 'touch', 'pen'])(
		'is true after a press of a %s, and false after a key and before the first input',
		(pointerType) => {
			expect(lastInputIsPointer()).toBe(false)

			document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType }))

			expect(lastInputIsPointer()).toBe(true)

			document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }))

			expect(lastInputIsPointer()).toBe(false)
		},
	)
})

describe('lastPressWithin', () => {
	it('names each element around the last press, also after a key', () => {
		const pressed = document.createElement('div')

		const icon = document.createElement('span')

		const other = document.createElement('div')

		pressed.append(icon)

		document.body.append(pressed, other)

		icon.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }))

		document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }))

		expect(lastPressWithin(pressed)).toBe(true)

		expect(lastPressWithin(other)).toBe(false)

		pressed.remove()

		other.remove()
	})
})

describe('lastInputEvent', () => {
	it('is null before the first input', () => {
		// A hook of the suite can give an input before the case starts.
		__resetLastInput()

		expect(lastInputEvent()).toEqual({ event: null, held: false, repeat: false })
	})

	it('holds a press until its pointer comes up', () => {
		const press = new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' })

		document.body.dispatchEvent(press)

		expect(lastInputEvent()).toEqual({ event: press, held: true, repeat: false })

		document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))

		expect(lastInputEvent()).toEqual({ event: press, held: false, repeat: false })
	})

	it('holds a press while a different pointer comes up', () => {
		const press = new PointerEvent('pointerdown', { bubbles: true, pointerId: 2 })

		document.body.dispatchEvent(press)

		document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }))

		expect(lastInputEvent().held).toBe(true)

		document.body.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 2 }))

		expect(lastInputEvent().held).toBe(false)
	})

	it('keeps the press as the input of its click, and records a click with no press', () => {
		const press = new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' })

		document.body.dispatchEvent(press)

		document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))

		expect(lastInputEvent().event).toBe(press)

		const activation = new MouseEvent('click', { bubbles: true, detail: 0 })

		document.body.dispatchEvent(activation)

		expect(lastInputEvent().event).toBe(activation)
	})

	it('marks a repeat of a held key', () => {
		const key = (repeat: boolean) =>
			document.body.dispatchEvent(
				new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight', repeat }),
			)

		key(false)

		expect(lastInputEvent().repeat).toBe(false)

		key(true)

		expect(lastInputEvent().repeat).toBe(true)
	})

	it('marks the click that the handler of a key repeat gives as a repeat, and no later click', () => {
		const activation = new MouseEvent('click', { bubbles: true, detail: 0 })

		const activate = () => document.body.dispatchEvent(activation)

		document.body.addEventListener('keydown', activate)

		document.body.dispatchEvent(
			new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight', repeat: true }),
		)

		document.body.removeEventListener('keydown', activate)

		expect(lastInputEvent()).toMatchObject({ event: activation, repeat: true })

		// A click of a script after the key event, such as from a timer.
		document.body.dispatchEvent(
			new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight', repeat: true }),
		)

		document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))

		expect(lastInputEvent().repeat).toBe(false)
	})

	it('clears the repeat on a press', () => {
		document.body.dispatchEvent(
			new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight', repeat: true }),
		)

		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }),
		)

		expect(lastInputEvent().repeat).toBe(false)
	})

	it('records a click that a phone moved from its press to a control near it', () => {
		// A tap beside a Segment presses the frame around it, and the phone
		// sends the click of the tap to the nearest item.
		const frame = document.createElement('div')

		const item = document.createElement('button')

		document.body.append(frame, item)

		frame.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))

		frame.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }))

		const moved = new MouseEvent('click', { bubbles: true, detail: 1 })

		item.dispatchEvent(moved)

		frame.remove()

		item.remove()

		expect(lastInputEvent()).toEqual({ event: moved, held: false, repeat: false })
	})

	it('keeps the press as the input of a click inside the host that captured its pointer', () => {
		// A drag captures the pointer on its host, and the drop moves the grip.
		// The browser hit-tests the click of the release at the finger, on an
		// element of the host that is not on the path of the press.
		const host = document.createElement('label')

		const grip = document.createElement('span')

		const input = document.createElement('input')

		host.append(grip, input)

		document.body.append(host)

		const finger = { bubbles: true, pointerId: 2, pointerType: 'touch' }

		const press = new PointerEvent('pointerdown', finger)

		grip.dispatchEvent(press)

		host.dispatchEvent(new PointerEvent('gotpointercapture', finger))

		host.dispatchEvent(new PointerEvent('pointerup', finger))

		input.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))

		host.remove()

		expect(lastInputEvent().event).toBe(press)
	})

	it('records a click that a phone moved onto an item in the element of the press', () => {
		// A tap beside the items presses the frame around them. The finger has
		// an implicit capture on the frame, so its release stays there. The
		// click that the phone moves onto an item is a different input.
		const frame = document.createElement('div')

		const item = document.createElement('button')

		frame.append(item)

		document.body.append(frame)

		const finger = { bubbles: true, pointerId: 2, pointerType: 'touch' }

		frame.dispatchEvent(new PointerEvent('pointerdown', finger))

		frame.dispatchEvent(new PointerEvent('gotpointercapture', finger))

		frame.dispatchEvent(new PointerEvent('pointerup', finger))

		const moved = new MouseEvent('click', { bubbles: true, detail: 1 })

		item.dispatchEvent(moved)

		frame.remove()

		expect(lastInputEvent().event).toBe(moved)
	})

	it('keeps the press as the input of its click when the target of the press leaves', () => {
		// A render can swap the element under the press. The click then goes to
		// the element around it.
		const item = document.createElement('div')

		const label = document.createElement('span')

		item.append(label)

		document.body.append(item)

		const press = new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' })

		label.dispatchEvent(press)

		label.remove()

		item.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))

		item.remove()

		expect(lastInputEvent().event).toBe(press)
	})

	it('keeps the input that a wheel forgot when the click of the press comes after it', () => {
		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }),
		)

		document.body.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 100 }))

		document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))

		expect(lastInputEvent().event).toBeNull()
	})

	it('forgets the input on a scroll of the wheel', () => {
		document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }))

		document.body.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 100 }))

		expect(lastInputEvent().event).toBeNull()
	})
})

describe('lastKeyTarget', () => {
	it('keeps the target of the key through the click that its handler gives, until a press', () => {
		const from = document.createElement('button')

		const to = document.createElement('button')

		document.body.append(from, to)

		expect(lastKeyTarget()).toBeNull()

		// A list that selects the item that its arrow key focuses clicks the item
		// in the handler of the key.
		from.addEventListener('keydown', () =>
			to.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })),
		)

		from.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }))

		expect(lastInputEvent().event).toBeInstanceOf(MouseEvent)

		expect(lastKeyTarget()).toBe(from)

		to.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }))

		expect(lastKeyTarget()).toBeNull()

		from.remove()

		to.remove()
	})

	it('forgets the key on a click that its handler does not give', () => {
		const from = document.createElement('button')

		document.body.append(from)

		from.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }))

		// A script or an assistive technology clicks after the key, with no press.
		from.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))

		expect(lastKeyTarget()).toBeNull()

		from.remove()
	})
})
