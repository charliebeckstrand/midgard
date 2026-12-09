import { act, createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Control } from '../../components/control'
import { Description, Field, Label, Message } from '../../components/fieldset'
import type { SignaturePadHandle } from '../../components/signature-pad'
import { SignaturePad } from '../../components/signature-pad'
import {
	configureStroke,
	drawSnapshot,
	getCanvasPoint,
} from '../../components/signature-pad/signature-pad-utilities'
import { Form } from '../../modules/form'
import {
	bySlot,
	fireEvent,
	getSlot,
	makeCanvasContext,
	renderUI,
	screen,
	setupUser,
} from '../helpers'
import { hydrateServerRender, serverMarkup } from '../helpers/hydrate'

describe('SignaturePad', () => {
	it('renders the canvas slot', () => {
		const { container } = renderUI(<SignaturePad />)

		const canvas = bySlot(container, 'signature-pad-canvas')

		expect(canvas).toBeInTheDocument()

		expect(canvas?.tagName).toBe('CANVAS')
	})

	it.each([
		[0, 1],
		[3, 3],
		[20, 6],
	])('holds strokeWidth=%s between 1 and 6', (strokeWidth, drawn) => {
		const context = makeCanvasContext()

		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)

		renderUI(<SignaturePad strokeWidth={strokeWidth} />)

		expect(context.lineWidth).toBe(drawn)
	})

	it('renders the placeholder when empty', () => {
		renderUI(<SignaturePad placeholder="Sign here" />)

		expect(screen.getByText('Sign here')).toBeInTheDocument()
	})

	it('marks the root as empty by default', () => {
		const { container } = renderUI(<SignaturePad />)

		expect(bySlot(container, 'signature-pad')).toHaveAttribute('data-empty', '')
	})

	it.for([
		['disabled', 'data-disabled'],
		['readOnly', 'data-readonly'],
	] as const)('hides the placeholder and sets the data attribute when %s', ([prop, attribute]) => {
		const { container } = renderUI(<SignaturePad {...{ [prop]: true }} placeholder="Sign here" />)

		expect(screen.queryByText('Sign here')).not.toBeInTheDocument()

		expect(bySlot(container, 'signature-pad')).toHaveAttribute(attribute, '')
	})

	it('shows the default cursor when readOnly', () => {
		const { container } = renderUI(<SignaturePad readOnly />)

		const canvas = bySlot(container, 'signature-pad-canvas')

		expect(canvas).toHaveClass('cursor-default')

		expect(canvas).not.toHaveClass('cursor-not-allowed')

		expect(canvas).not.toHaveClass('cursor-crosshair')
	})

	it('keeps the not-allowed cursor when disabled and readOnly', () => {
		const { container } = renderUI(<SignaturePad disabled readOnly />)

		expect(bySlot(container, 'signature-pad-canvas')).toHaveClass('cursor-not-allowed')
	})

	it('does not render the clear action when empty', () => {
		const { container } = renderUI(<SignaturePad />)

		expect(bySlot(container, 'signature-pad-clear')).not.toBeInTheDocument()
	})

	it('forwards an imperative handle with clear, toDataURL, and isEmpty', () => {
		const ref = createRef<SignaturePadHandle>()

		renderUI(<SignaturePad ref={ref} />)

		expect(typeof ref.current?.clear).toBe('function')

		expect(typeof ref.current?.toDataURL).toBe('function')

		expect(ref.current?.isEmpty()).toBe(true)
	})

	it('renders the clear action for a non-empty pad and clears on click', () => {
		const onChange = vi.fn()

		const { container } = renderUI(
			<SignaturePad value="data:image/png;base64,AAAA" onValueChange={onChange} />,
		)

		const clearButton = getSlot(container, 'signature-pad-clear')

		expect(clearButton).toBeInTheDocument()

		fireEvent.click(clearButton)

		expect(onChange).toHaveBeenCalledWith(null)
	})

	// The ink of a stroke that Escape cancels is already on the canvas, so the
	// value takes it, and the pointer draws no more.
	it('commits a stroke that Escape cancels, and draws no more after it', () => {
		const onValueChange = vi.fn()

		const context = makeCanvasContext()

		const { container } = renderUI(<SignaturePad onValueChange={onValueChange} />)

		const canvas = getSlot(container, 'signature-pad-canvas') as HTMLCanvasElement

		vi.spyOn(canvas, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)

		vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:,stroke')

		fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, isPrimary: true })

		fireEvent.keyDown(canvas, { key: 'Escape' })

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith('data:,stroke')

		fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 20, clientY: 20 })

		expect(context.lineTo).not.toHaveBeenCalled()
	})

	it.each([
		['the context menu of a mouse', () => fireEvent.contextMenu(window)],
		[
			'the loss of the capture',
			(canvas: HTMLElement) => fireEvent.lostPointerCapture(canvas, { pointerId: 1 }),
		],
	])('commits a stroke that %s cancels', (_name, cancel) => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<SignaturePad onValueChange={onValueChange} />)

		const canvas = getSlot(container, 'signature-pad-canvas') as HTMLCanvasElement

		vi.spyOn(canvas, 'getContext').mockReturnValue(
			makeCanvasContext() as unknown as CanvasRenderingContext2D,
		)

		vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:,stroke')

		fireEvent.pointerDown(canvas, {
			pointerId: 1,
			button: 0,
			isPrimary: true,
			pointerType: 'mouse',
		})

		cancel(canvas)

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith('data:,stroke')
	})

	it('commits a stroke that runs when the pad unmounts', () => {
		const onValueChange = vi.fn()

		const { container, unmount } = renderUI(<SignaturePad onValueChange={onValueChange} />)

		const canvas = getSlot(container, 'signature-pad-canvas') as HTMLCanvasElement

		vi.spyOn(canvas, 'getContext').mockReturnValue(
			makeCanvasContext() as unknown as CanvasRenderingContext2D,
		)

		vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:,stroke')

		fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, isPrimary: true })

		unmount()

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith('data:,stroke')
	})

	it('names the clear action with the label option', () => {
		const { container } = renderUI(
			<SignaturePad value="data:image/png;base64,AAAA" clearable={{ label: 'Clear name' }} />,
		)

		expect(getSlot(container, 'signature-pad-clear')).toHaveAccessibleName('Clear name')
	})

	it('returns focus to the canvas after clearing', async () => {
		const { container } = renderUI(<SignaturePad defaultValue="data:image/png;base64,AAAA" />)

		const canvas = getSlot(container, 'signature-pad-canvas')

		const user = setupUser()

		await user.click(getSlot(container, 'signature-pad-clear'))

		// The clear button unmounts once the pad is empty; focus must return to the
		// canvas rather than falling to <body>.
		expect(bySlot(container, 'signature-pad-clear')).not.toBeInTheDocument()

		expect(canvas).toHaveFocus()
	})

	it('omits the clear action when readOnly even with a value', () => {
		const { container } = renderUI(<SignaturePad readOnly value="data:image/png;base64,AAAA" />)

		expect(bySlot(container, 'signature-pad-clear')).not.toBeInTheDocument()
	})

	it('names the canvas as an image and conveys its empty state', () => {
		const { container } = renderUI(<SignaturePad aria-label="Customer signature" />)

		const canvas = bySlot(container, 'signature-pad-canvas')

		// role="img" on canvas: a bare <canvas> has no implicit role, so aria-label
		// requires an explicit role to be honored by assistive tech.
		expect(canvas).toHaveRole('img')

		expect(canvas).toHaveAttribute('aria-label', 'Customer signature, empty')
	})

	it('takes its name from the Field Label', () => {
		renderUI(
			<Field>
				<Label as="span">Witness signature</Label>
				<SignaturePad value="data:image/png;base64,AAAA" />
			</Field>,
		)

		expect(screen.getByRole('img', { name: 'Witness signature' })).toBeInTheDocument()
	})

	it('says that a pad named by a Field Label is empty', () => {
		renderUI(
			<Field>
				<Label as="span">Witness signature</Label>
				<SignaturePad />
			</Field>,
		)

		expect(screen.getByRole('img', { name: 'Witness signature empty' })).toBeInTheDocument()
	})

	it('lets an aria-label win over the Field Label', () => {
		renderUI(
			<Field>
				<Label as="span">Witness signature</Label>
				<SignaturePad aria-label="Signer" />
			</Field>,
		)

		expect(screen.getByRole('img', { name: 'Signer, empty' })).toBeInTheDocument()
	})

	it('falls back to "Signature" with no Label', () => {
		renderUI(<SignaturePad />)

		expect(screen.getByRole('img', { name: 'Signature, empty' })).toBeInTheDocument()
	})

	it('draws the focus ring on the pad while the canvas has the keyboard focus', () => {
		const { container } = renderUI(<SignaturePad />)

		expect(getSlot(container, 'signature-pad')).toHaveClass(
			'has-[canvas:focus-visible]:outline-2',
			'has-[canvas:focus-visible]:outline-focus-600',
		)
	})

	it('keeps a dark ink on its white surface in the dark theme', () => {
		const { container } = renderUI(<SignaturePad />)

		const pad = getSlot(container, 'signature-pad')

		const placeholder = getSlot(container, 'signature-pad-placeholder')

		// The canvas reads the pad's computed `color` as its default stroke. A
		// `dark:` text color would draw light ink on the white surface.
		expect(pad).toHaveClass('bg-white', 'text-zinc-950')

		for (const element of [pad, placeholder]) {
			expect(element.className).not.toMatch(/\bdark:text-/)
		}
	})
})

describe('getCanvasPoint', () => {
	it('returns null when the canvas is missing', () => {
		expect(getCanvasPoint(null, { x: 10, y: 20 })).toBeNull()
	})

	it('returns a canvas-relative point when the canvas is provided', () => {
		const canvas = document.createElement('canvas')

		canvas.getBoundingClientRect = () => DOMRect.fromRect({ x: 5, y: 10, width: 100, height: 100 })

		expect(getCanvasPoint(canvas, { x: 25, y: 30 })).toEqual({ x: 20, y: 20 })
	})
})

describe('configureStroke', () => {
	it('assigns stroke properties to the context', () => {
		const context = makeCanvasContext()

		configureStroke(context, '#ff0000', 3)

		expect(context.lineCap).toBe('round')

		expect(context.lineJoin).toBe('round')

		expect(context.strokeStyle).toBe('#ff0000')

		expect(context.lineWidth).toBe(3)
	})
})

describe('drawSnapshot', () => {
	it('is a no-op when the canvas has no 2d context', () => {
		const canvas = document.createElement('canvas')

		canvas.getContext = () => null

		expect(() => drawSnapshot(canvas, 'data:,')).not.toThrow()
	})

	it('draws the loaded image onto the canvas at its CSS dimensions', () => {
		const canvas = document.createElement('canvas')

		const drawImage = vi.fn()

		vi.spyOn(canvas, 'getContext').mockReturnValue(makeCanvasContext({ drawImage }))

		canvas.getBoundingClientRect = () => DOMRect.fromRect({ width: 200, height: 80 })

		let captured: HTMLImageElement | null = null

		vi.stubGlobal(
			'Image',
			class extends Image {
				constructor() {
					super()

					captured = this
				}
			},
		)

		drawSnapshot(canvas, 'data:,hello')

		;(captured as HTMLImageElement | null)?.onload?.(new Event('load'))

		expect(drawImage).toHaveBeenCalledExactlyOnceWith(captured, 0, 0, 200, 80)
	})
})

describe('SignaturePad value on the server', () => {
	const value = 'data:image/png;base64,c2lnbg=='

	it('paints the value as an image in the server markup', () => {
		const markup = serverMarkup(<SignaturePad defaultValue={value} />)

		expect(getSlot(markup, 'signature-pad-value')).toHaveAttribute('src', value)

		expect(bySlot(markup, 'signature-pad-placeholder')).toBeNull()
	})

	it('keeps the image through hydration, until the canvas paints the value', () => {
		// A canvas with no size waits to paint (a hidden pad).
		vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
			DOMRect.fromRect({ width: 384, height: 158 }),
		)

		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(makeCanvasContext())

		let decode: HTMLImageElement | null = null

		vi.stubGlobal(
			'Image',
			class extends Image {
				constructor() {
					super()

					decode = this
				}
			},
		)

		const { container, onRecoverableError } = hydrateServerRender(
			<SignaturePad defaultValue={value} />,
		)

		expect(onRecoverableError).not.toHaveBeenCalled()

		// The image of the value decodes after hydration, so the image stays.
		expect(getSlot(container, 'signature-pad-value')).toHaveAttribute('src', value)

		act(() => {
			;(decode as HTMLImageElement | null)?.onload?.(new Event('load'))
		})

		// The canvas shows the value now.
		expect(bySlot(container, 'signature-pad-value')).toBeNull()
	})

	it('shows the image again while a value that the canvas held decodes again', () => {
		// A canvas with no size waits to paint (a hidden pad).
		vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
			DOMRect.fromRect({ width: 384, height: 158 }),
		)

		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(makeCanvasContext())

		const decodes: HTMLImageElement[] = []

		vi.stubGlobal(
			'Image',
			class extends Image {
				constructor() {
					super()

					decodes.push(this)
				}
			},
		)

		const { container, rerender } = renderUI(<SignaturePad value={value} />)

		act(() => {
			decodes[0]?.onload?.(new Event('load'))
		})

		expect(bySlot(container, 'signature-pad-value')).toBeNull()

		rerender(<SignaturePad value={null} />)

		rerender(<SignaturePad value={value} />)

		// The clear wiped the canvas, so the image shows the value until it decodes.
		expect(getSlot(container, 'signature-pad-value')).toHaveAttribute('src', value)
	})

	it('paints no image for a stroke, which the canvas already holds', () => {
		const { container } = renderUI(<SignaturePad />)

		const canvas = getSlot(container, 'signature-pad-canvas') as HTMLCanvasElement

		vi.spyOn(canvas, 'getContext').mockReturnValue(
			makeCanvasContext() as unknown as CanvasRenderingContext2D,
		)

		vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:,stroke')

		fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, isPrimary: true })

		fireEvent.pointerUp(canvas, { pointerId: 1 })

		expect(container.firstElementChild).not.toHaveAttribute('data-empty')

		expect(bySlot(container, 'signature-pad-value')).toBeNull()
	})

	it('drops the decode of a value when a stroke commits before it ends', () => {
		vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
			DOMRect.fromRect({ width: 384, height: 158 }),
		)

		const drawImage = vi.fn()

		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
			makeCanvasContext({ drawImage }),
		)

		let decode: HTMLImageElement | null = null

		vi.stubGlobal(
			'Image',
			class extends Image {
				constructor() {
					super()

					decode = this
				}
			},
		)

		const { container } = renderUI(<SignaturePad defaultValue={value} />)

		const canvas = getSlot(container, 'signature-pad-canvas') as HTMLCanvasElement

		vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:,stroke')

		fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, isPrimary: true })

		fireEvent.pointerUp(canvas, { pointerId: 1 })

		expect(decode).not.toBeNull()

		act(() => {
			;(decode as HTMLImageElement | null)?.onload?.(new Event('load'))
		})

		// The stroke is the value now, so the old value paints neither on the
		// canvas nor as an image under it.
		expect(drawImage).not.toHaveBeenCalled()

		expect(bySlot(container, 'signature-pad-value')).toBeNull()
	})

	it('paints no image for an empty pad', () => {
		expect(bySlot(serverMarkup(<SignaturePad />), 'signature-pad-value')).toBeNull()
	})
})

describe('SignaturePad + Control', () => {
	it('stops drawing under a disabled Control', () => {
		const { container } = renderUI(
			<Control disabled>
				<SignaturePad />
			</Control>,
		)

		expect(bySlot(container, 'signature-pad')).toHaveAttribute('data-disabled')

		expect(bySlot(container, 'signature-pad-canvas')).toHaveAttribute('aria-disabled', 'true')
	})

	it('reads read-only from an enclosing Control', () => {
		const { container } = renderUI(
			<Control readOnly>
				<SignaturePad />
			</Control>,
		)

		expect(bySlot(container, 'signature-pad')).toHaveAttribute('data-readonly')
	})

	it('shows the success ring of an enclosing Control', () => {
		const { container } = renderUI(
			<Control severity="success">
				<SignaturePad />
			</Control>,
		)

		expect(bySlot(container, 'signature-pad-canvas')).toHaveAttribute('data-valid')
	})

	it('surfaces invalid state from an enclosing Control onto the canvas', () => {
		const { container } = renderUI(
			<Control severity="error">
				<SignaturePad />
			</Control>,
		)

		const canvas = bySlot(container, 'signature-pad-canvas')

		expect(canvas).toHaveAttribute('aria-invalid', 'true')

		expect(canvas).toHaveAttribute('data-invalid')

		// The pad paints the ring from the canvas state, as a checkbox does.
		expect(bySlot(container, 'signature-pad')).toHaveClass('has-[[data-invalid]]:ring-red-600')
	})

	it('points the canvas aria-describedby at the control description and message', () => {
		const { container } = renderUI(
			<Control id="sig" severity="error">
				<Description>Sign above the line</Description>
				<SignaturePad />
				<Message>Signature required</Message>
			</Control>,
		)

		const describedBy = bySlot(container, 'signature-pad-canvas')?.getAttribute('aria-describedby')

		expect(describedBy).toContain('sig-description')

		expect(describedBy).toContain('sig-error')
	})
})

describe('SignaturePad + Form', () => {
	const DATA_URL = 'data:image/png;base64,iVBORw0KGgo='

	it('seeds from Form.defaultValues, rendering a non-empty pad', () => {
		const { container } = renderUI(
			<Form defaultValues={{ sig: DATA_URL }}>
				<SignaturePad name="sig" />
			</Form>,
		)

		// A seeded value starts non-empty: the clear action renders and the root
		// is not flagged empty.
		expect(bySlot(container, 'signature-pad')).not.toHaveAttribute('data-empty')

		expect(bySlot(container, 'signature-pad-clear')).toBeInTheDocument()
	})

	it('lets an explicit null value override a seeded bound field', () => {
		const { container } = renderUI(
			<Form defaultValues={{ sig: DATA_URL }}>
				{/* null = controlled with no value; wins over the bound field. */}
				<SignaturePad name="sig" value={null} onValueChange={() => {}} />
			</Form>,
		)

		expect(bySlot(container, 'signature-pad')).toHaveAttribute('data-empty', '')
	})

	it('does not mark the field touched on a pointer release with no stroke', () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ sig: null as string | null }}
				validate={{ sig: (v) => (v == null ? 'Signature required' : undefined) }}
				validateOn="touched"
			>
				<SignaturePad name="sig" />
			</Form>,
		)

		const canvas = getSlot(container, 'signature-pad-canvas')

		// A press that began outside the pad releases over it: no stroke ends.
		fireEvent.pointerUp(canvas)

		expect(canvas).not.toHaveAttribute('aria-invalid')
	})

	it('merges a field-level error into the canvas invalid state once touched', () => {
		const ref = createRef<SignaturePadHandle>()

		const { container } = renderUI(
			<Form
				defaultValues={{ sig: DATA_URL as string | null }}
				validate={{ sig: (v) => (v == null ? 'Signature required' : undefined) }}
				validateOn="touched"
			>
				<SignaturePad name="sig" ref={ref} />
			</Form>,
		)

		const canvas = getSlot(container, 'signature-pad-canvas')

		expect(canvas).not.toHaveAttribute('aria-invalid')

		// clear() empties the value and marks the field touched; the rule then
		// fails and the error surfaces on the canvas.
		act(() => ref.current?.clear())

		expect(canvas).toHaveAttribute('aria-invalid', 'true')
	})
})
