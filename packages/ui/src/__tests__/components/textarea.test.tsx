import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import { Control } from '../../components/control'
import { Field, Label } from '../../components/fieldset'
import { Textarea, TextareaSkeleton } from '../../components/textarea'
import { Form } from '../../modules/form'
import { HeadlessProvider } from '../../providers/headless'
import {
	bySlot,
	fireEvent,
	getSlot,
	readDensityStep,
	renderUI,
	screen,
	setupUser,
	touchMoveCanceled,
} from '../helpers'

describe('Textarea', () => {
	it('merges aria-labelledby after the Field label', () => {
		const { container } = renderUI(
			<>
				<span id="notes-hint">Markdown</span>
				<Field>
					<Label>Notes</Label>
					<Textarea aria-labelledby="notes-hint" />
				</Field>
			</>,
		)

		const textarea = getSlot(container, 'textarea')

		const labelId = getSlot(container, 'label').getAttribute('id')

		expect(textarea).toHaveAttribute('aria-labelledby', `${labelId} notes-hint`)

		expect(textarea).toHaveAccessibleName('Notes Markdown')
	})

	it('gives the text of each edit to onValueChange', async () => {
		const onValueChange = vi.fn()

		const user = setupUser()

		renderUI(<Textarea aria-label="Notes" onValueChange={onValueChange} />)

		await user.type(screen.getByRole('textbox', { name: 'Notes' }), 'a{Enter}')

		expect(onValueChange.mock.calls).toEqual([['a'], ['a\n']])
	})

	it('renders with data-slot="textarea"', () => {
		const { container } = renderUI(<Textarea />)

		const el = bySlot(container, 'textarea')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('TEXTAREA')
	})

	it('picks up the glass variant from a glass context', () => {
		const { container: plain } = renderUI(<Textarea />)

		const { container: glass } = renderUI(<Textarea />, { glass: true })

		expect(getSlot(glass, 'control-frame').className).not.toBe(
			getSlot(plain, 'control-frame').className,
		)
	})

	it('renders actions below the textarea', () => {
		const { container } = renderUI(<Textarea actions={<span>send</span>} />)

		expect(bySlot(container, 'textarea')).toBeInTheDocument()

		expect(screen.getByText('send')).toBeInTheDocument()
	})

	it('renders the actions row as a span inside the span frame', () => {
		const { container } = renderUI(<Textarea actions={<span>send</span>} />)

		// The ControlFrame is a `<span>`, which takes phrasing content only.
		expect(getSlot(container, 'textarea-actions').tagName).toBe('SPAN')

		expect(getSlot(container, 'control-frame').querySelector('div')).toBeNull()
	})

	it.each([null, false, '', true])('renders no actions row for actions={%j}', (actions) => {
		const { container } = renderUI(<Textarea actions={actions} resize="vertical" />)

		expect(bySlot(container, 'textarea-actions')).not.toBeInTheDocument()

		expect(getSlot(container, 'textarea').className).toContain('resize-y')
	})

	it('sizes the actions one step below the textarea, as the Input affixes do', () => {
		const { container } = renderUI(<Textarea size="sm" actions={<Button>send</Button>} />)

		expect(readDensityStep(getSlot(container, 'button'))).toBe('xs')
	})

	it('cancels the mousedown of a button in the actions row, so the press keeps the focus', () => {
		renderUI(<Textarea actions={<Button>send</Button>} />)

		// fireEvent returns false when a handler cancels the default.
		expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'send' }))).toBe(false)
	})

	it('cancels the mousedown of the gap between the actions, so the press keeps the focus', () => {
		const { container } = renderUI(<Textarea actions={<Button>send</Button>} />)

		expect(fireEvent.mouseDown(getSlot(container, 'textarea-actions'))).toBe(false)
	})

	it('cancels the mousedown of a text between the actions, so the press keeps the focus', () => {
		renderUI(<Textarea actions={<span>12 left</span>} />)

		expect(fireEvent.mouseDown(screen.getByText('12 left'))).toBe(false)
	})

	it('keeps the mousedown default of a control in the actions row that is not a button', () => {
		renderUI(
			<Textarea
				actions={
					<select aria-label="model">
						<option>a</option>
					</select>
				}
			/>,
		)

		expect(fireEvent.mouseDown(screen.getByRole('combobox', { name: 'model' }))).toBe(true)
	})

	it('keeps the mousedown default of an action under headless context, which renders no row', () => {
		renderUI(
			<HeadlessProvider>
				<Textarea actions={<Button>send</Button>} />
			</HeadlessProvider>,
		)

		expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'send' }))).toBe(true)
	})

	it('gives the textarea an id outside a Control', () => {
		const { container } = renderUI(<Textarea />)

		expect(getSlot(container, 'textarea').id).not.toBe('')
	})

	it('renders a bare textarea under headless context', () => {
		const { container } = renderUI(
			<HeadlessProvider>
				<Textarea className="custom" actions={<span>send</span>} />
			</HeadlessProvider>,
		)

		const el = getSlot(container, 'textarea')

		expect(el.className).toBe('custom')

		expect(container.firstElementChild).toBe(el)

		// The actions are content, so they stay, with no row around them.
		expect(el.nextElementSibling).toBe(screen.getByText('send'))

		expect(bySlot(container, 'textarea-actions')).not.toBeInTheDocument()
	})

	it('coerces a null controlled value to an empty string and stays controlled', async () => {
		// §7.3: a wrapper signaling "empty" with value={null} keeps the textarea
		// controlled rather than silently flipping it to uncontrolled.
		const { container } = renderUI(<Textarea value={null} onChange={() => {}} />)

		const el = getSlot<HTMLTextAreaElement>(container, 'textarea')

		expect(el.value).toBe('')

		const user = setupUser()

		await user.type(el, 'abc')

		// Controlled with a fixed '' value: keystrokes can't mutate it.
		expect(el.value).toBe('')
	})

	it('leaves value={undefined} uncontrolled (§7.3)', async () => {
		// §7.3: undefined leaves the control uncontrolled, unlike null; native
		// defaultValue drives it and keystrokes mutate freely.
		const { container } = renderUI(
			<Textarea value={undefined} defaultValue="hi" onChange={() => {}} />,
		)

		const el = getSlot<HTMLTextAreaElement>(container, 'textarea')

		expect(el.value).toBe('hi')

		const user = setupUser()

		await user.type(el, '!')

		expect(el.value).toBe('hi!')
	})

	it('keeps an explicit controlled value over a Form binding of the same name', () => {
		// An explicit `value` wins over the enclosing Form's store, matching Input.
		const { container } = renderUI(
			<Form defaultValues={{ bio: 'stored' }}>
				<Textarea name="bio" value="explicit" onChange={() => {}} />
			</Form>,
		)

		const el = getSlot<HTMLTextAreaElement>(container, 'textarea')

		expect(el.value).toBe('explicit')
	})

	it('drops defaultValue from a bound textarea (§7.2)', () => {
		// React warns of a textarea with both a value and a defaultValue, and the
		// console guard fails the test on that warning.
		const { container } = renderUI(
			<Form defaultValues={{ bio: '' }}>
				<Textarea name="bio" defaultValue="seed" />
			</Form>,
		)

		const el = getSlot<HTMLTextAreaElement>(container, 'textarea')

		expect(el.value).toBe('')

		expect(el.defaultValue).not.toBe('seed')
	})
})

describe('Textarea invalid', () => {
	it('marks the field invalid with `invalid`', () => {
		const { container } = renderUI(<Textarea aria-label="Notes" invalid />)

		const el = getSlot<HTMLTextAreaElement>(container, 'textarea')

		expect(el).toHaveAttribute('aria-invalid', 'true')

		expect(el).toHaveAttribute('data-invalid')
	})

	it('leaves the field valid when `invalid` is omitted', () => {
		const { container } = renderUI(<Textarea aria-label="Notes" />)

		expect(getSlot(container, 'textarea')).not.toHaveAttribute('aria-invalid')
	})

	it('lets `invalid={false}` win over an error from the enclosing Control', () => {
		const { container } = renderUI(
			<Control severity="error">
				<Textarea aria-label="Notes" invalid={false} />
			</Control>,
		)

		expect(getSlot(container, 'textarea')).not.toHaveAttribute('aria-invalid')
	})

	it('takes the error of the enclosing Control when `invalid` is omitted', () => {
		const { container } = renderUI(
			<Control severity="error">
				<Textarea aria-label="Notes" />
			</Control>,
		)

		expect(getSlot(container, 'textarea')).toHaveAttribute('aria-invalid', 'true')
	})

	it('keeps the bound invalid state over a stray aria-invalid rest prop (§3.9)', () => {
		const { container } = renderUI(
			<Control severity="error">
				<Textarea aria-label="Notes" aria-invalid={false} />
			</Control>,
		)

		const el = getSlot<HTMLTextAreaElement>(container, 'textarea')

		expect(el).toHaveAttribute('aria-invalid', 'true')

		expect(el).toHaveAttribute('data-invalid')
	})

	it('lets a wrapper re-anchor the data-slot of the textarea (§3.9)', () => {
		const { container } = renderUI(<Textarea aria-label="Notes" data-slot="chat-prompt" />)

		expect(getSlot(container, 'chat-prompt').tagName).toBe('TEXTAREA')

		expect(bySlot(container, 'textarea')).toBeNull()
	})
})

// Safari on iOS and iPadOS draws no native resize grip, so a touch device gets
// the grip of the Textarea. jsdom has no layout, so each test gives the field
// an offset size.
describe('Textarea touch grip', () => {
	function drag(grip: Element, from: { x: number; y: number }, to: { x: number; y: number }) {
		const press = { isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' }

		fireEvent.pointerDown(grip, { ...press, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(grip, { ...press, clientX: to.x, clientY: to.y })

		fireEvent.pointerUp(grip, { ...press, clientX: to.x, clientY: to.y })
	}

	function sized(container: HTMLElement, width: number, height: number) {
		const field = getSlot<HTMLTextAreaElement>(container, 'textarea')

		Object.defineProperty(field, 'offsetWidth', { configurable: true, value: width })

		Object.defineProperty(field, 'offsetHeight', { configurable: true, value: height })

		return field
	}

	it.each([
		['vertical', 'h-4'],
		['horizontal', 'w-4'],
	] as const)('renders a grip on the edge that resize="%s" moves', (resize, edge) => {
		const { container } = renderUI(<Textarea resize={resize} />)

		const grip = getSlot(container, 'textarea-grip')

		expect(grip).toHaveAttribute('aria-hidden', 'true')

		expect(grip.className).toContain('pointer-coarse:block')

		expect(grip.className).toContain(edge)

		expect(getSlot(container, 'textarea').className).toContain('pointer-coarse:resize-none')
	})

	it('renders no grip for resize="none", with actions, or under headless context', () => {
		const { container: fixed } = renderUI(<Textarea />)

		const { container: actions } = renderUI(
			<Textarea resize="vertical" actions={<span>send</span>} />,
		)

		const { container: headless } = renderUI(
			<HeadlessProvider>
				<Textarea resize="vertical" />
			</HeadlessProvider>,
		)

		for (const container of [fixed, actions, headless]) {
			expect(bySlot(container, 'textarea-grip')).not.toBeInTheDocument()
		}
	})

	it('sizes a resize="auto" field to its content with actions, and renders no grip', () => {
		const { container } = renderUI(<Textarea resize="auto" actions={<span>send</span>} />)

		expect(getSlot(container, 'textarea')).toHaveClass('field-sizing-content', 'resize-none')

		expect(bySlot(container, 'textarea-grip')).not.toBeInTheDocument()
	})

	it('sets the height of the field from a vertical drag', () => {
		const { container } = renderUI(<Textarea resize="vertical" />)

		const field = sized(container, 300, 80)

		drag(getSlot(container, 'textarea-grip'), { x: 10, y: 100 }, { x: 40, y: 160 })

		expect(field.style.height).toBe('140px')

		expect(field.style.width).toBe('')
	})

	it('widens a right-to-left field from a drag to the left', () => {
		const { container } = renderUI(
			<div dir="rtl" style={{ direction: 'rtl' }}>
				<Textarea resize="horizontal" />
			</div>,
		)

		const field = sized(container, 300, 80)

		drag(getSlot(container, 'textarea-grip'), { x: 100, y: 10 }, { x: 40, y: 50 })

		expect(field.style.width).toBe('360px')

		expect(field.style.height).toBe('')
	})

	// Escape cancels the drag, and the field gets the inline size of the start
	// again: none for a field that had none.
	it.each([
		['no inline height', ''],
		['an inline height', '90px'],
	])('puts back %s when Escape cancels a drag', (_name, inline) => {
		const { container } = renderUI(<Textarea resize="vertical" />)

		const field = sized(container, 300, 80)

		field.style.height = inline

		const grip = getSlot(container, 'textarea-grip')

		const finger = { isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' }

		fireEvent.pointerDown(grip, { ...finger, clientX: 10, clientY: 100 })

		fireEvent.pointerMove(grip, { ...finger, clientX: 10, clientY: 160 })

		expect(field.style.height).toBe('140px')

		fireEvent.keyDown(window, { key: 'Escape' })

		expect(field.style.height).toBe(inline)

		fireEvent.pointerMove(grip, { ...finger, clientX: 10, clientY: 200 })

		expect(field.style.height).toBe(inline)
	})

	it('ignores a second pointer while one drags the grip', () => {
		const { container } = renderUI(<Textarea resize="vertical" />)

		const field = sized(container, 300, 80)

		const grip = getSlot(container, 'textarea-grip')

		const finger = { isPrimary: true, button: 0, pointerType: 'touch' }

		fireEvent.pointerDown(grip, { ...finger, pointerId: 1, clientY: 100 })

		fireEvent.pointerMove(grip, { ...finger, pointerId: 2, clientY: 400 })

		expect(field.style.height).toBe('')

		fireEvent.pointerMove(grip, { ...finger, pointerId: 1, clientY: 120 })

		expect(field.style.height).toBe('100px')
	})

	// The grip keeps the pan of the other axis, so a swipe along that axis is the
	// scroll of the page, and a press inside the slop of a tap moves nothing.
	it('resizes only for a finger that moves along the axis of the grip', () => {
		const { container } = renderUI(<Textarea resize="vertical" />)

		const field = sized(container, 300, 80)

		const grip = getSlot(container, 'textarea-grip')

		const finger = { isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' }

		fireEvent.pointerDown(grip, { ...finger, clientX: 100, clientY: 100 })

		fireEvent.pointerMove(grip, { ...finger, clientX: 100, clientY: 106 })

		expect(field.style.height).toBe('')

		fireEvent.pointerMove(grip, { ...finger, clientX: 130, clientY: 110 })

		fireEvent.pointerMove(grip, { ...finger, clientX: 130, clientY: 160 })

		fireEvent.pointerUp(grip, { ...finger, clientX: 130, clientY: 160 })

		expect(field.style.height).toBe('')

		drag(grip, { x: 100, y: 100 }, { x: 104, y: 140 })

		expect(field.style.height).toBe('120px')
	})

	it('holds the page still while a finger drags the grip, and not for a tap', () => {
		const { container } = renderUI(<Textarea resize="vertical" />)

		const field = sized(container, 300, 80)

		const grip = getSlot(container, 'textarea-grip')

		const finger = { isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' }

		fireEvent.pointerDown(grip, { ...finger, clientX: 100, clientY: 100 })

		fireEvent.pointerUp(grip, { ...finger, clientX: 100, clientY: 100 })

		expect(field.style.height).toBe('')

		fireEvent.pointerDown(grip, { ...finger, clientX: 100, clientY: 100 })

		expect(touchMoveCanceled(grip)).toBe(false)

		fireEvent.pointerMove(grip, { ...finger, clientX: 100, clientY: 140 })

		expect(touchMoveCanceled(grip)).toBe(true)

		fireEvent.pointerUp(grip, { ...finger, clientX: 100, clientY: 140 })
	})

	// A pen has no implicit capture. A pen that leaves the small grip while the
	// press waits must still send its release to the grip.
	it('captures a pen at the press, before the press drags', () => {
		const { container } = renderUI(<Textarea resize="vertical" />)

		const grip = getSlot(container, 'textarea-grip')

		fireEvent.pointerDown(grip, { isPrimary: true, button: 0, pointerId: 1, pointerType: 'pen' })

		expect(grip.hasPointerCapture(1)).toBe(true)
	})
})

describe('TextareaSkeleton', () => {
	it('writes an explicit size as its own density scope', () => {
		const { container: scoped } = renderUI(<TextareaSkeleton />)

		const { container: lg } = renderUI(<TextareaSkeleton size="lg" />)

		expect(bySlot(scoped, 'placeholder')).not.toHaveAttribute('data-density')

		expect(bySlot(lg, 'placeholder')).toHaveAttribute('data-density', 'lg')
	})

	it('reserves one line for each row', () => {
		const { container } = renderUI(<TextareaSkeleton rows={5} />)

		const strut = getSlot(container, 'placeholder').firstElementChild as HTMLElement

		expect(strut.style.height).toBe('5lh')
	})
})
