import { fc } from '@fast-check/vitest'
import { act, within as inside, renderHook } from '@testing-library/react'
import { Profiler, createRef, useState } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ColorPanel, ColorPicker } from '../../components/color'
import { ColorPanelView } from '../../components/color/color-panel'
import {
	colorHueName,
	hexToHsva,
	hexToRgba,
	hsvaToCss,
	hsvaToHex,
	hsvaToRgba,
	rgbaToHsva,
	serializeColor,
} from '../../components/color/color-utilities'
import type { ColorFormat, Hsva } from '../../components/color/types'
import { useColorState } from '../../components/color/use-color-state'
import { Control } from '../../components/control'
import { Description, Field, Fieldset, Label, Message } from '../../components/fieldset'
import { Form, useFormActions } from '../../modules/form'
import { GlassProvider } from '../../providers/glass'
import { WCAG_NON_TEXT, contrastRatio } from '../../utilities/contrast'
import {
	allBySlot,
	attach,
	bySlot,
	fireEvent,
	getAllSlots,
	getSlot,
	present,
	renderUI,
	screen,
	setupUser,
} from '../helpers'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'
import { hydrate } from '../helpers/hydrate'
import { test } from '../helpers/property'
import { stubClipboard } from '../helpers/stub-clipboard'

const within = (a: number, b: number, tolerance = 2) => Math.abs(a - b) <= tolerance

/** Stubs a platform `EyeDropper` whose picker never settles. */
function stubEyeDropper() {
	vi.stubGlobal(
		'EyeDropper',
		class {
			open = () => new Promise<never>(() => {})
		},
	)
}

/** One sRGB channel, from 0 to 1. */
const unit = fc.double({ min: 0, max: 1, noNaN: true })

describe('color conversions', () => {
	it('round-trips fully-saturated and neutral hex exactly', () => {
		for (const hex of [
			'#ff0000',
			'#00ff00',
			'#0000ff',
			'#ffff00',
			'#00ffff',
			'#ff00ff',
			'#ffffff',
			'#000000',
			'#808080',
		]) {
			const hsva = hexToHsva(hex)

			expect(hsva).not.toBeNull()

			expect(hsvaToHex(hsva as NonNullable<typeof hsva>)).toBe(hex)
		}
	})

	it('round-trips arbitrary hex within rounding tolerance', () => {
		for (const hex of ['#3b82f6', '#7f3fbf', '#14b8a6']) {
			const out = hsvaToHex(hexToHsva(hex) as NonNullable<ReturnType<typeof hexToHsva>>)

			const a = hexToRgba(hex) as NonNullable<ReturnType<typeof hexToRgba>>

			const b = hexToRgba(out) as NonNullable<ReturnType<typeof hexToRgba>>

			expect(within(a.r, b.r)).toBe(true)

			expect(within(a.g, b.g)).toBe(true)

			expect(within(a.b, b.b)).toBe(true)
		}
	})

	it('parses shorthand and alpha hex, rejecting junk', () => {
		expect(hexToRgba('#abc')).toEqual({ r: 170, g: 187, b: 204, a: 1 })

		expect(hexToRgba('ff0000')).toEqual({ r: 255, g: 0, b: 0, a: 1 })

		expect(hexToRgba('#ff000080')?.a).toBeCloseTo(0.502, 2)

		expect(hexToRgba('not-a-color')).toBeNull()

		expect(hexToRgba('#12345')).toBeNull()
	})

	it('emits an 8-digit hex when alpha is requested', () => {
		expect(hsvaToHex({ h: 0, s: 100, v: 100, a: 1 }, true)).toBe('#ff0000ff')

		expect(hsvaToHex({ h: 0, s: 100, v: 100, a: 0.5 }, true)).toBe('#ff000080')
	})

	it('keeps rgb exact through an HSVA round-trip (lossless internal precision)', () => {
		const rgba = { r: 12, g: 200, b: 90, a: 1 }

		expect(hsvaToRgba(rgbaToHsva(rgba))).toEqual(rgba)
	})

	it('reaches every byte value on a channel: the RGB inputs never snap', () => {
		// Full-precision HSV round-trips every RGB byte value exactly
		// (0-255 inclusive).
		for (let n = 0; n <= 255; n++) {
			const base = { r: n, g: 100, b: 200, a: 1 }

			expect(hsvaToRgba(rgbaToHsva(base))).toEqual(base)
		}
	})

	/** The hex that a preset chip compares, alpha included. */
	const hex = (hsva: Hsva) => hsvaToHex(hsva, true)

	it('ignores hue when saturation or value collapses it', () => {
		expect(hex({ h: 0, s: 0, v: 100, a: 1 })).toBe(hex({ h: 200, s: 0, v: 100, a: 1 }))

		expect(hex({ h: 0, s: 0, v: 0, a: 1 })).toBe(hex({ h: 200, s: 0, v: 0, a: 1 }))

		expect(hex({ h: 0, s: 100, v: 100, a: 1 })).not.toBe(hex({ h: 120, s: 100, v: 100, a: 1 }))
	})

	it('ignores saturation at zero value, where every saturation renders black', () => {
		expect(hex({ h: 0, s: 0, v: 0, a: 1 })).toBe(hex({ h: 200, s: 50, v: 0, a: 1 }))

		expect(hex({ h: 0, s: 100, v: 0, a: 1 })).toBe(hex({ h: 0, s: 0, v: 0, a: 1 }))
	})

	it('matches hue 360 to hue 0, because both render the same color', () => {
		expect(hex({ h: 360, s: 100, v: 100, a: 1 })).toBe(hex({ h: 0, s: 100, v: 100, a: 1 }))
	})

	it('tells apart two colors that differ by one byte', () => {
		const toHsva = (hex: string) => hexToHsva(hex) as Hsva

		// The two colors of each pair have the same rounded HSVA channels, but different bytes.
		for (const [a, b] of [
			['#fefefe', '#ffffff'],
			['#010101', '#000000'],
			['#f04444', '#ef4444'],
			['#ff000081', '#ff000082'],
		] as const) {
			expect(hex(toHsva(a)), `${a} and ${b}`).not.toBe(hex(toHsva(b)))
		}

		expect(hex({ h: 0, s: 100, v: 100, a: 0.5 })).toBe(hex(toHsva('#ff000080')))
	})

	it('wraps a hue below 0 on the red arm to the top of the circle', () => {
		expect(rgbaToHsva({ r: 255, g: 0, b: 128, a: 1 }).h).toBeCloseTo(329.9, 1)
	})

	it('serializes an hsva with whole channels and an alpha of two decimals', () => {
		expect(serializeColor({ h: 10.4, s: 50.6, v: 99.5, a: 0.254 }, 'hsva', true)).toEqual({
			h: 10,
			s: 51,
			v: 100,
			a: 0.25,
		})
	})

	it('builds a css rgba fill, dropping alpha unless requested', () => {
		expect(hsvaToCss({ h: 0, s: 100, v: 100, a: 0.5 })).toBe('rgba(255, 0, 0, 1)')

		expect(hsvaToCss({ h: 0, s: 100, v: 100, a: 0.5 }, true)).toBe('rgba(255, 0, 0, 0.5)')
	})
})

describe('colorHueName', () => {
	it.each([
		['#ef4444', 'red'],
		['#f43f5e', 'red'],
		['#f97316', 'orange'],
		['#f59e0b', 'orange'],
		['#eab308', 'yellow'],
		['#84cc16', 'green'],
		['#10b981', 'green'],
		['#14b8a6', 'cyan'],
		['#06b6d4', 'cyan'],
		['#3b82f6', 'blue'],
		['#6366f1', 'blue'],
		['#8b5cf6', 'purple'],
		['#d946ef', 'pink'],
		['#ec4899', 'pink'],
		['#ffffff', 'white'],
		['#a1a1aa', 'gray'],
		['#52525b', 'gray'],
		['#000000', 'black'],
		['#1a0000', 'black'],
	] as const)('names %s as %s', (hex, name) => {
		const hsva = hexToHsva(hex)

		if (!hsva) throw new Error(`${hex} does not parse`)

		expect(colorHueName(hsva)).toBe(name)
	})

	it('reads a hue past 360 degrees as the same hue, and ignores the alpha', () => {
		expect(colorHueName({ h: 360 + 220, s: 80, v: 80, a: 0.2 })).toBe('blue')
	})
})

describe('ColorPanel', () => {
	// The visible label names each channel input, and no aria-label replaces it.
	it('names each channel input by its visible label', () => {
		renderUI(<ColorPanel defaultValue="#3b82f6" alpha />)

		for (const name of ['R channel', 'G channel', 'B channel', 'Alpha channel']) {
			const input = screen.getByRole('spinbutton', { name })

			expect(input).not.toHaveAttribute('aria-label')

			// The visible letter starts the name (WCAG 2.5.3).
			expect(
				(input as HTMLInputElement).labels?.[0]?.querySelector('[aria-hidden="true"]')?.textContent,
			).toBe(name[0])
		}
	})

	it('keeps the Field identity off the channel inputs', () => {
		const { container } = renderUI(
			<Control required>
				<Field severity="error">
					<Label>Brand color</Label>
					<ColorPanel defaultValue="#3b82f6" />
					<Message>Pick a color</Message>
				</Field>
			</Control>,
		)

		const label = getSlot<HTMLLabelElement>(container, 'label')

		const channels = getAllSlots<HTMLInputElement>(container, 'color-channel-input')

		for (const channel of channels) {
			expect(channel.id).not.toBe(label.htmlFor)

			expect(channel).not.toBeRequired()

			expect(channel).not.toHaveAttribute('aria-describedby')

			expect(channel).not.toHaveAttribute('aria-invalid')
		}
	})

	it('keeps the Field identity off the hex input and its label', () => {
		const { container } = renderUI(
			<Control required>
				<Field severity="error">
					<Label>Brand color</Label>
					<ColorPanel defaultValue="#3b82f6" />
					<Message>Pick a color</Message>
				</Field>
			</Control>,
		)

		const [fieldLabel, ...others] = getAllSlots<HTMLLabelElement>(container, 'label')

		const hex = getSlot<HTMLInputElement>(container, 'color-hex-input')

		expect(hex.tagName).toBe('INPUT')

		expect(hex).not.toBeRequired()

		// The '#' prefix describes the input, and the Field message does not.
		expect(hex).toHaveAccessibleDescription('#')

		expect(hex).not.toHaveAttribute('aria-invalid')

		expect(hex).toHaveAccessibleName('Hex')

		for (const label of others) expect(label.id).not.toBe(fieldLabel?.id)
	})

	it('keeps the hex field left to right under a right-to-left ancestor', () => {
		const { container } = renderUI(
			<div dir="rtl">
				<ColorPanel defaultValue="#ff0000" />
			</div>,
		)

		const frame = present(
			getSlot(container, 'color-hex-input').closest('[data-slot="control-frame"]'),
			'the frame of the hex field',
		)

		expect(frame.closest('[dir]')).toHaveAttribute('dir', 'ltr')
	})

	it('renders the area, a hue slider, hex input, and swatches', () => {
		const { container } = renderUI(<ColorPanel defaultValue="#3b82f6" />)

		expect(bySlot(container, 'color-panel')).toBeInTheDocument()

		expect(bySlot(container, 'color-area')).toBeInTheDocument()

		expect(bySlot(container, 'color-slider')).toHaveAttribute('data-channel', 'hue')

		expect(bySlot(container, 'color-hex-input')).toBeInTheDocument()

		expect(allBySlot(container, 'color-swatch').length).toBeGreaterThan(0)
	})

	// §4.3: the panel renders a `<div>`, so it takes the native props of a div.
	it('forwards native props and the ref to its root', () => {
		const ref = createRef<HTMLDivElement>()

		const { container } = renderUI(
			<ColorPanel ref={ref} id="brand" aria-label="Brand color" data-testid="panel" />,
		)

		const panel = getSlot(container, 'color-panel')

		expect(ref.current).toBe(panel)

		expect(panel).toHaveAttribute('id', 'brand')

		expect(panel).toHaveAttribute('aria-label', 'Brand color')

		expect(panel).toHaveAttribute('data-testid', 'panel')
	})

	it('supports Page keys on the sliders (APG slider pattern)', () => {
		const { container } = renderUI(<ColorPanel defaultValue="#3b82f6" />)

		const slider = getSlot<HTMLInputElement>(container, 'color-slider-input')

		const hue = () => Number(slider.value)

		const before = hue()

		fireEvent.keyDown(slider, { key: 'PageDown' })

		expect(hue()).toBe(before - 10)

		fireEvent.keyDown(slider, { key: 'PageUp' })

		expect(hue()).toBe(before)
	})

	it('adds the alpha slider only when alpha is enabled', () => {
		const { container: opaque } = renderUI(<ColorPanel defaultValue="#3b82f6" />)

		expect(allBySlot(opaque, 'color-slider')).toHaveLength(1)

		const { container: translucent } = renderUI(<ColorPanel alpha defaultValue="#3b82f6" />)

		expect(allBySlot(translucent, 'color-slider')).toHaveLength(2)
	})

	it('renders three rgb channel inputs, four with alpha', () => {
		const { container: opaque } = renderUI(<ColorPanel defaultValue="#3b82f6" />)

		expect(allBySlot(opaque, 'color-channel-input')).toHaveLength(3)

		const { container: translucent } = renderUI(<ColorPanel alpha defaultValue="#3b82f6" />)

		expect(allBySlot(translucent, 'color-channel-input')).toHaveLength(4)
	})

	it('hides the swatches when swatches is false', () => {
		const { container } = renderUI(<ColorPanel defaultValue="#3b82f6" swatches={false} />)

		expect(allBySlot(container, 'color-swatch')).toHaveLength(0)
	})

	it('exposes the swatches as a named radio group with one checked chip', () => {
		const onValueChange = vi.fn()

		renderUI(
			<ColorPanel
				defaultValue="#ffffff"
				swatches={['#ffffff', '#000000', '#ffffff']}
				onValueChange={onValueChange}
			/>,
		)

		const group = screen.getByRole('radiogroup', { name: 'Swatches' })

		const radios = inside(group).getAllByRole('radio')

		expect(radios).toHaveLength(3)

		// A repeated color checks its first chip only.
		expect(radios.map((radio) => (radio as HTMLInputElement).checked)).toEqual([true, false, false])

		// Each chip is named by a coarse name of its color and its hex code.
		expect(radios.map((radio) => radio.getAttribute('aria-label'))).toEqual([
			'White, #FFFFFF',
			'Black, #000000',
			'White, #FFFFFF',
		])

		fireEvent.click(screen.getByRole('radio', { name: 'Black, #000000' }))

		expect(onValueChange).toHaveBeenLastCalledWith('#000000')

		expect(screen.getByRole('radio', { name: 'Black, #000000' })).toBeChecked()

		expect(inside(group).queryAllByRole('button')).toHaveLength(0)
	})

	it('checks no chip for a custom color', () => {
		renderUI(<ColorPanel defaultValue="#123456" swatches={['#ffffff', '#000000']} />)

		for (const radio of screen.getAllByRole('radio')) {
			expect(radio).toBeUnchecked()
		}
	})

	// The check mark is the sign of the checked chip that is not a hue (WCAG 1.4.1).
	it.each(['#ffffff', '#3b82f6', '#0000001a'])(
		'draws a check mark on the checked %s chip only',
		(value) => {
			const { container } = renderUI(
				<ColorPanel alpha defaultValue={value} swatches={[value, '#a1a1aa']} />,
			)

			const [checked, unchecked] = getAllSlots(container, 'color-swatch')

			for (const slot of ['color-swatch-check', 'color-swatch-halo']) {
				expect(bySlot(present(checked, 'checked chip'), slot)).not.toBeNull()

				expect(bySlot(present(unchecked, 'unchecked chip'), slot)).toBeNull()
			}
		},
	)

	// The mark is white over a black outline. One of the two inks clears 3:1 on
	// each color, so the mark shows on each chip. A translucent chip shows the
	// surface under the panel, and the claim holds for each color of the blend.
	test.prop([fc.tuple(unit, unit, unit)])(
		'one ink of the check mark clears 3:1 on each chip color',
		(color) => {
			const best = Math.max(contrastRatio('white', color), contrastRatio('black', color))

			expect(best).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
		},
	)

	it('draws no check mark for a custom color', () => {
		const { container } = renderUI(
			<ColorPanel defaultValue="#123456" swatches={['#ffffff', '#000000']} />,
		)

		expect(bySlot(container, 'color-swatch-check')).toBeNull()
	})

	// The `name` of ColorPanel binds a ui Form only, so a native form must not submit a checked chip.
	it('keeps a checked swatch out of the data of a native form', () => {
		const { container } = renderUI(
			<form>
				<ColorPanel defaultValue="#ffffff" swatches={['#ffffff', '#000000']} />
			</form>,
		)

		expect(screen.getByRole('radio', { name: 'White, #FFFFFF' })).toBeChecked()

		const form = present<HTMLFormElement>(container.querySelector('form'), 'the native form')

		expect([...new FormData(form).keys()]).toEqual([])
	})

	it('gives each chip its own key when the swatches repeat a color', () => {
		// The console guard fails the case on the message of React for a repeated key.
		const { container } = renderUI(
			<ColorPanel defaultValue="#3b82f6" swatches={['#ffffff', '#000000', '#ffffff']} />,
		)

		expect(allBySlot(container, 'color-swatch')).toHaveLength(3)
	})

	// `swatches` takes hex only. A preset that does not parse paints its chip,
	// but the chip sets no color and is never checked.
	it('warns in development of a swatch that is not hex, one time for each list', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const { rerender } = renderUI(
			<ColorPanel defaultValue="#ffffff" swatches={['#ffffff', 'red', '#000']} />,
		)

		expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('"red"'))

		expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('#ffffff'))

		// A new array that holds the same presets does not warn again.
		rerender(<ColorPanel defaultValue="#ffffff" swatches={['#ffffff', 'red', '#000']} />)

		expect(warn).toHaveBeenCalledTimes(1)
	})

	it('warns of nothing when each swatch is hex', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderUI(<ColorPanel defaultValue="#ffffff" />)

		renderUI(
			<ColorPanel
				alpha
				defaultValue="#ffffff"
				swatches={['#fff', '#fff8', '#000000', '#00000080']}
			/>,
		)

		expect(warn).not.toHaveBeenCalled()
	})

	it('commits a shorthand hex on Enter, before a form submits', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<ColorPanel defaultValue="#3b82f6" onValueChange={onValueChange} />,
		)

		const hex = getSlot<HTMLInputElement>(container, 'color-hex-input')

		const user = setupUser()

		await user.clear(hex)

		await user.type(hex, 'abc')

		expect(onValueChange).not.toHaveBeenCalled()

		await user.keyboard('{Enter}')

		expect(onValueChange.mock.calls).toEqual([['#aabbcc']])

		expect(hex).toHaveValue('aabbcc')

		// An incomplete hex commits nothing and stays for the reader to finish.
		await user.clear(hex)

		await user.type(hex, '12345{Enter}')

		expect(hex).toHaveValue('12345')

		expect(onValueChange).toHaveBeenCalledOnce()
	})

	it('keeps a hex draft when the window loses the focus and gets it back', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<ColorPanel defaultValue="#3b82f6" onValueChange={onValueChange} />,
		)

		const hex = getSlot<HTMLInputElement>(container, 'color-hex-input')

		const user = setupUser()

		await user.clear(hex)

		await user.type(hex, 'abc')

		// The window blurs the input, which stays the active element.
		fireEvent.blur(hex)

		fireEvent.focus(hex)

		expect(onValueChange).not.toHaveBeenCalled()

		expect(hex).toHaveValue('abc')

		await user.tab()

		expect(onValueChange.mock.calls).toEqual([['#aabbcc']])
	})

	it('commits a shorthand hex when the entry closes, not while the digits are typed', () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<ColorPanel alpha defaultValue="#3b82f6ff" onValueChange={onValueChange} />,
		)

		const hex = getSlot<HTMLInputElement>(container, 'color-hex-input')

		fireEvent.focus(hex)

		// Each prefix of `12345678` that is 3 or 4 digits long parses as shorthand.
		for (const draft of ['1', '12', '123', '1234', '12345', '123456', '1234567']) {
			fireEvent.change(hex, { target: { value: draft } })
		}

		// `123456` is a full hex, so it commits live.
		expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(['#123456ff'])

		fireEvent.change(hex, { target: { value: '12345678' } })

		expect(onValueChange).toHaveBeenLastCalledWith('#12345678')

		// A shorthand that stays in the field commits when the field loses focus.
		fireEvent.change(hex, { target: { value: 'abc' } })

		expect(onValueChange).toHaveBeenCalledTimes(2)

		fireEvent.blur(hex)

		expect(onValueChange).toHaveBeenLastCalledWith('#aabbccff')
	})

	// A space around a shorthand does not make it a full hex, so it still
	// waits for the close of the entry.
	it('commits a shorthand with a space around it when the entry closes', () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<ColorPanel defaultValue="#3b82f6" onValueChange={onValueChange} />,
		)

		const hex = getSlot<HTMLInputElement>(container, 'color-hex-input')

		fireEvent.change(hex, { target: { value: ' abc ' } })

		expect(onValueChange).not.toHaveBeenCalled()

		fireEvent.blur(hex)

		expect(onValueChange).toHaveBeenLastCalledWith('#aabbcc')
	})

	it('copies the hex with its # prefix', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined)

		stubClipboard({ writeText })

		const { container } = renderUI(<ColorPanel defaultValue="#3b82f6" />)

		await act(async () => {
			fireEvent.click(getSlot(container, 'copy-button'))
		})

		expect(writeText).toHaveBeenCalledWith('#3b82f6')
	})

	it('draws no swatch group for an empty swatches array', () => {
		const { container } = renderUI(<ColorPanel defaultValue="#3b82f6" swatches={[]} />)

		expect(bySlot(container, 'color-swatches')).toBeNull()
	})

	describe('eyedropper', () => {
		// A render that does not hydrate draws the button in its first commit,
		// and starts no second render.
		it('draws the eyedropper in the first commit of a client render', () => {
			stubEyeDropper()

			const commits: boolean[] = []

			renderUI(
				<Profiler
					id="panel"
					onRender={() => {
						commits.push(!!document.querySelector('[data-slot="color-eyedropper"]'))
					}}
				>
					<ColorPanel defaultValue="#3b82f6" />
				</Profiler>,
			)

			expect(commits).toEqual([true])
		})

		// The server cannot read the API, so it draws no button, and the
		// hydration render agrees. The render after hydration adds the button
		// only where the API exists.
		it.each([
			['exists', true],
			['does not exist', false],
		])('adds the button after hydration only where the API %s', (_, api) => {
			const element = <ColorPanel defaultValue="#3b82f6" />

			const markup = renderToString(element)

			expect(markup).not.toContain('color-eyedropper')

			if (api) stubEyeDropper()

			const container = attach(document.createElement('div'))

			container.innerHTML = markup

			const { onRecoverableError } = hydrate(container, element)

			expect(onRecoverableError).not.toHaveBeenCalled()

			const button = bySlot(container, 'color-eyedropper')

			if (api) expect(button).toBeInTheDocument()
			else expect(button).toBeNull()
		})

		// The eyedropper comes before the copy button in the suffix of the hex
		// field. So the button that the render after hydration adds takes free
		// space of the field, and the copy button keeps its place.
		it('puts the eyedropper in the hex field, before the copy button', () => {
			stubEyeDropper()

			const { container } = renderUI(<ColorPanel defaultValue="#3b82f6" />)

			const suffix = getSlot(container, 'suffix')

			const eyedropper = getSlot(container, 'color-eyedropper')

			const copy = getSlot(container, 'copy-button')

			expect(suffix).toContainElement(eyedropper)

			expect(suffix).toContainElement(copy)

			expect(
				eyedropper.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy()
		})

		// A client render where the API does not exist draws no button.
		it('draws no eyedropper where the API does not exist', () => {
			const { container } = renderUI(<ColorPanel defaultValue="#3b82f6" />)

			expect(bySlot(container, 'color-eyedropper')).toBeNull()
		})

		// The pick settles after the panel locked. The write refuses it, though
		// the eyedropper holds the setter of the unlocked panel.
		it.each([
			[
				'its own readOnly',
				(locked: boolean, onValueChange: (value: string) => void) => (
					<ColorPanel readOnly={locked} defaultValue="#3b82f6" onValueChange={onValueChange} />
				),
			],
			[
				'an enclosing Fieldset',
				(locked: boolean, onValueChange: (value: string) => void) => (
					<Fieldset readOnly={locked}>
						<ColorPanel defaultValue="#3b82f6" onValueChange={onValueChange} />
					</Fieldset>
				),
			],
			[
				'the disabled prop of a ColorPicker',
				(locked: boolean, onValueChange: (value: string) => void) => (
					<ColorPicker
						defaultOpen
						disabled={locked}
						defaultValue="#3b82f6"
						onValueChange={onValueChange}
					/>
				),
			],
			[
				'an enclosing disabled Fieldset of a ColorPicker',
				(locked: boolean, onValueChange: (value: string) => void) => (
					<Fieldset disabled={locked}>
						<ColorPicker defaultOpen defaultValue="#3b82f6" onValueChange={onValueChange} />
					</Fieldset>
				),
			],
		])('refuses a pick that settles after %s locks the panel', async (_, render) => {
			let settle: (result: { sRGBHex: string }) => void = () => {}

			vi.stubGlobal(
				'EyeDropper',
				class {
					open = () =>
						new Promise<{ sRGBHex: string }>((resolve) => {
							settle = resolve
						})
				},
			)

			const onValueChange = vi.fn()

			const { container, rerender } = renderUI(render(false, onValueChange))

			fireEvent.click(getSlot(container, 'color-eyedropper'))

			rerender(render(true, onValueChange))

			await act(async () => settle({ sRGBHex: '#ff0000' }))

			expect(onValueChange).not.toHaveBeenCalled()

			expect(getSlot(container, 'color-hex-input')).toHaveValue('3b82f6')
		})
	})

	// §7.3: `null` keeps the panel controlled with no color. The panel paints
	// black and ignores `defaultValue`, in each format.
	it('paints black, not defaultValue, for a null value in each format', () => {
		const hex = renderUI(<ColorPanel value={null} defaultValue="#3b82f6" />)

		expect(getSlot(hex.container, 'color-hex-input')).toHaveValue('000000')

		const hsva = renderUI(
			<ColorPanel format="hsva" value={null} defaultValue={{ h: 217, s: 76, v: 96, a: 1 }} />,
		)

		expect(getSlot(hsva.container, 'color-hex-input')).toHaveValue('000000')
	})
})

describe('ColorPanel lock cascade', () => {
	const swatches = ['#ef4444', '#3b82f6']

	it.each([
		['its own prop', <ColorPanel key="prop" disabled defaultValue="#ef4444" swatches={swatches} />],
		[
			'an enclosing Control',
			<Control key="control" disabled>
				<ColorPanel defaultValue="#ef4444" swatches={swatches} />
			</Control>,
		],
		[
			'a disabled Fieldset',
			<Fieldset key="fieldset" disabled>
				<ColorPanel defaultValue="#ef4444" swatches={swatches} disabled={false} />
			</Fieldset>,
		],
	])('disables each part and hides the eyedropper from %s', (_, ui) => {
		// The API exists, so only the lock hides the eyedropper.
		stubEyeDropper()

		const { container } = renderUI(ui)

		expect(getSlot(container, 'color-panel')).toHaveAttribute('data-disabled')

		expect(getSlot(container, 'color-area')).toHaveAttribute('aria-disabled', 'true')

		expect(getSlot(container, 'color-area')).toHaveAttribute('tabindex', '-1')

		expect(getSlot(container, 'color-slider-input')).toBeDisabled()

		expect(getSlot(container, 'color-hex-input')).toBeDisabled()

		for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()

		expect(bySlot(container, 'color-eyedropper')).toBeNull()
	})

	it('lets an explicit disabled={false} win over a disabled Control', () => {
		const { container } = renderUI(
			<Control disabled>
				<ColorPanel defaultValue="#ef4444" disabled={false} />
			</Control>,
		)

		expect(getSlot(container, 'color-panel')).not.toHaveAttribute('data-disabled')

		expect(getSlot(container, 'color-slider-input')).toBeEnabled()
	})

	it.each([
		[
			'its own prop',
			(onValueChange: (value: string) => void) => (
				<ColorPanel
					readOnly
					defaultValue="#ef4444"
					swatches={swatches}
					onValueChange={onValueChange}
				/>
			),
		],
		[
			'an enclosing Control',
			(onValueChange: (value: string) => void) => (
				<Control readOnly>
					<ColorPanel defaultValue="#ef4444" swatches={swatches} onValueChange={onValueChange} />
				</Control>
			),
		],
		[
			'a locked Fieldset',
			(onValueChange: (value: string) => void) => (
				<Fieldset readOnly>
					<ColorPanel defaultValue="#ef4444" swatches={swatches} onValueChange={onValueChange} />
				</Fieldset>
			),
		],
	])('keeps each part focusable and refuses each change from %s', (_, render) => {
		// The API exists, so only the lock hides the eyedropper.
		stubEyeDropper()

		const onValueChange = vi.fn()

		const { container } = renderUI(render(onValueChange))

		expect(getSlot(container, 'color-panel')).toHaveAttribute('data-readonly')

		const area = getSlot(container, 'color-area')

		expect(area).toHaveAttribute('aria-readonly', 'true')

		expect(area).toHaveAttribute('tabindex', '0')

		const slider = getSlot<HTMLInputElement>(container, 'color-slider-input')

		expect(slider).toBeEnabled()

		expect(slider).toHaveAttribute('aria-readonly', 'true')

		expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-readonly', 'true')

		const hex = getSlot<HTMLInputElement>(container, 'color-hex-input')

		expect(hex).toHaveAttribute('readonly')

		expect(bySlot(container, 'color-eyedropper')).toBeNull()

		fireEvent.keyDown(area, { key: 'ArrowRight' })

		fireEvent.keyDown(slider, { key: 'PageUp' })

		fireEvent.change(slider, { target: { value: '200' } })

		fireEvent.click(screen.getByRole('radio', { name: /#3B82F6/ }))

		expect(onValueChange).not.toHaveBeenCalled()

		expect(slider).toHaveValue('0')

		expect(screen.getByRole('radio', { name: /#EF4444/ })).toBeChecked()
	})
})

describe('ColorPanel + Form', () => {
	it('seeds the color from Form.defaultValues and writes a change back to the field', () => {
		renderUI(
			<Form defaultValues={{ color: '#ef4444' }}>
				<ColorPanel name="color" defaultValue="#000000" swatches={['#ef4444', '#3b82f6']} />
				<FieldProbe name="color" />
			</Form>,
		)

		expect(screen.getByRole('radio', { name: /#EF4444/ })).toBeChecked()

		fireEvent.click(screen.getByRole('radio', { name: /#3B82F6/ }))

		expect(getFieldProbe('color')).toHaveTextContent('#3b82f6')

		expect(getFieldProbe('color')).toHaveAttribute('data-touched', 'true')

		expect(screen.getByRole('radio', { name: /#3B82F6/ })).toBeChecked()
	})

	it('paints black, not defaultValue, while the bound field is empty (§7.2)', () => {
		const { container } = renderUI(
			<Form defaultValues={{}}>
				<ColorPanel name="color" defaultValue="#ef4444" />
			</Form>,
		)

		expect(getSlot<HTMLInputElement>(container, 'color-hex-input')).toHaveValue('000000')
	})

	it.each([undefined, ''])(
		'checks no swatch while the bound field is %j, so a press of black chooses it',
		(color) => {
			renderUI(
				<Form defaultValues={{ color }}>
					<ColorPanel name="color" swatches={['#000000', '#ef4444']} />
					<FieldProbe name="color" />
				</Form>,
			)

			const black = screen.getByRole('radio', { name: 'Black, #000000' })

			expect(black).toBeUnchecked()

			fireEvent.click(black)

			expect(getFieldProbe('color')).toHaveTextContent('#000000')

			expect(black).toBeChecked()
		},
	)

	it('marks the panel invalid while the bound field has an error', () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ color: '' }}
				validate={{ color: () => 'Pick a color.' }}
				validateOn="change"
			>
				<ColorPanel name="color" swatches={['#ef4444']} />
			</Form>,
		)

		const panel = getSlot(container, 'color-panel')

		expect(panel).not.toHaveAttribute('aria-invalid')

		fireEvent.click(screen.getByRole('radio', { name: /#EF4444/ }))

		expect(panel).toHaveAttribute('aria-invalid', 'true')

		expect(panel).toHaveAttribute('data-invalid')
	})

	it('names its group with the Field label and describes it with the error', async () => {
		renderUI(
			<Form defaultValues={{ color: '' }} validate={{ color: () => 'Pick a color.' }}>
				<Field>
					<Label>Brand color</Label>
					<ColorPanel name="color" />
					<Message name="color" />
				</Field>
				<button type="submit">Submit</button>
			</Form>,
		)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
		})

		const panel = screen.getByRole('group', { name: 'Brand color' })

		expect(panel).toHaveAttribute('data-slot', 'color-panel')

		expect(panel).toHaveAttribute('aria-invalid', 'true')

		expect(panel).toHaveAccessibleDescription('Pick a color.')
	})

	it('takes the focus on a refused submit', async () => {
		const { container } = renderUI(
			<Form defaultValues={{ color: '' }} validate={{ color: () => 'Pick a color.' }}>
				<ColorPanel name="color" />
				<button type="submit">Submit</button>
			</Form>,
		)

		screen.getByRole('button', { name: 'Submit' }).focus()

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(getSlot(container, 'color-panel').contains(document.activeElement)).toBe(true)
	})
})

describe('ColorPicker', () => {
	it('shows the warning ring of an enclosing Control', () => {
		const { container } = renderUI(
			<Control severity="warning">
				<ColorPicker defaultValue="#ef4444" />
			</Control>,
		)

		expect(bySlot(container, 'color-picker-button')).toHaveAttribute('data-warning')
	})

	it('lets an explicit disabled={false} win over a disabled Control', () => {
		const { container } = renderUI(
			<Control disabled>
				<ColorPicker defaultValue="#ef4444" disabled={false} />
			</Control>,
		)

		expect(bySlot(container, 'color-picker-button')).toBeEnabled()
	})

	it('makes an open panel read-only when readOnly turns on', () => {
		const { container, rerender } = renderUI(<ColorPicker defaultValue="#ef4444" />)

		fireEvent.click(getSlot(container, 'color-picker-button'))

		expect(getSlot(document.body, 'color-area')).not.toHaveAttribute('aria-readonly')

		rerender(<ColorPicker defaultValue="#ef4444" readOnly />)

		expect(getSlot(document.body, 'color-panel')).toHaveAttribute('data-readonly')

		expect(getSlot(document.body, 'color-area')).toHaveAttribute('aria-readonly', 'true')
	})

	it('lets a panel that is open when readOnly turns on close from the trigger', () => {
		const { container, rerender } = renderUI(<ColorPicker defaultValue="#ef4444" />)

		const button = getSlot(container, 'color-picker-button')

		fireEvent.click(button)

		expect(button).toBeExpanded()

		rerender(<ColorPicker defaultValue="#ef4444" readOnly />)

		fireEvent.click(button)

		expect(button).toBeCollapsed()
	})

	it.each([
		['its own prop', <ColorPicker key="prop" defaultValue="#ef4444" readOnly />],
		[
			'an enclosing Control',
			<Control key="control" readOnly>
				<ColorPicker defaultValue="#ef4444" />
			</Control>,
		],
	])(
		'keeps a trigger that is read-only from %s in the tab order, and does not open the panel',
		async (_, ui) => {
			const user = setupUser()

			const { container } = renderUI(ui)

			const button = getSlot(container, 'color-picker-button')

			expect(button).not.toBeDisabled()

			// The trigger is a combobox, which takes aria-readonly.
			expect(button).toHaveAttribute('aria-readonly', 'true')

			expect(button).not.toHaveAttribute('aria-disabled')

			expect(button).toHaveAttribute('data-readonly')

			await user.tab()

			expect(button).toHaveFocus()

			expect(button).toHaveTextContent('#EF4444')

			fireEvent.click(button)

			expect(button).toBeCollapsed()

			expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
		},
	)

	it.each([
		['a press', (user: ReturnType<typeof setupUser>, button: HTMLElement) => user.click(button)],
		['Enter', (user: ReturnType<typeof setupUser>) => user.keyboard('{Enter}')],
		['Space', (user: ReturnType<typeof setupUser>) => user.keyboard(' ')],
		['ArrowDown', (user: ReturnType<typeof setupUser>) => user.keyboard('{ArrowDown}')],
	])('does not open a read-only picker on %s', async (_, activate) => {
		const user = setupUser()

		const { container } = renderUI(<ColorPicker defaultValue="#ef4444" readOnly />)

		const button = getSlot(container, 'color-picker-button')

		await user.tab()

		expect(button).toHaveFocus()

		await activate(user, button)

		expect(button).toHaveFocus()

		expect(button).toBeCollapsed()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	// A select-only combobox opens on the vertical arrows, as DatePicker and
	// Listbox do (APG).
	it.each(['{ArrowDown}', '{ArrowUp}'])(
		'opens the panel from the closed trigger with %s',
		async (key) => {
			const user = setupUser()

			const { container } = renderUI(<ColorPicker defaultValue="#ef4444" />)

			const button = getSlot<HTMLButtonElement>(container, 'color-picker-button')

			button.focus()

			await user.keyboard(key)

			expect(button).toBeExpanded()

			expect(screen.getByRole('dialog')).toBeInTheDocument()
		},
	)

	it.each([
		['its own prop', <ColorPicker key="prop" defaultValue="#ef4444" disabled />],
		[
			'an enclosing Control',
			<Control key="control" disabled>
				<ColorPicker defaultValue="#ef4444" />
			</Control>,
		],
		[
			'its own prop, with readOnly',
			<ColorPicker key="both" defaultValue="#ef4444" disabled readOnly />,
		],
	])('keeps native disabled on a trigger that is disabled from %s', (_, ui) => {
		const { container } = renderUI(ui)

		expect(getSlot(container, 'color-picker-button')).toBeDisabled()
	})

	it('puts the required state of a Control on the trigger, a combobox', () => {
		const { container } = renderUI(
			<Control required>
				<ColorPicker defaultValue="#ef4444" />
			</Control>,
		)

		const button = getSlot(container, 'color-picker-button')

		expect(button).toHaveRole('combobox')

		expect(button).toHaveAttribute('aria-required', 'true')
	})

	// A select-only combobox takes its value from its content, so the hex code
	// is the value after the name of the Field label.
	it('takes its name from a Field label and its value from the hex code', () => {
		renderUI(
			<Field>
				<Label>Brand color</Label>
				<ColorPicker defaultValue="#ef4444" />
			</Field>,
		)

		const trigger = screen.getByRole('combobox', { name: 'Brand color' })

		expect(trigger).not.toHaveAttribute('aria-label')

		expect(trigger).toHaveTextContent('#EF4444')
	})

	it('takes its name from a Field label over its aria-label, as DatePicker does', async () => {
		renderUI(
			<Field>
				<Label>Brand color</Label>
				<ColorPicker defaultValue="#ef4444" aria-label="Accent" />
			</Field>,
		)

		const trigger = await screen.findByRole('combobox', { name: 'Brand color' })

		expect(trigger).not.toHaveAttribute('aria-label')
	})

	it('names a trigger with no Field label from its aria-label, or as Color', () => {
		const { rerender } = renderUI(<ColorPicker defaultValue="#ef4444" />)

		expect(screen.getByRole('combobox', { name: 'Color' })).toBeInTheDocument()

		rerender(<ColorPicker defaultValue="#ef4444" aria-label="Accent" />)

		expect(screen.getByRole('combobox', { name: 'Accent' })).toBeInTheDocument()
	})

	// §7.3: an owner clears a controlled picker with `null`. The picker stays
	// controlled, so it paints black and does not go back to `defaultValue`.
	it('paints black when a controlled value goes to null, in each format', () => {
		const hex = renderUI(<ColorPicker value="#ef4444" defaultValue="#3b82f6" />)

		const hexButton = getSlot(hex.container, 'color-picker-button')

		expect(hexButton).toHaveTextContent('#EF4444')

		hex.rerender(<ColorPicker value={null} defaultValue="#3b82f6" />)

		expect(hexButton).toHaveTextContent('#000000')

		const blue = { h: 217, s: 76, v: 96, a: 1 }

		const hsva = renderUI(
			<ColorPicker format="hsva" value={{ h: 0, s: 100, v: 100, a: 1 }} defaultValue={blue} />,
		)

		const hsvaButton = getSlot(hsva.container, 'color-picker-button')

		expect(hsvaButton).toHaveTextContent('#FF0000')

		hsva.rerender(<ColorPicker format="hsva" value={null} defaultValue={blue} />)

		expect(hsvaButton).toHaveTextContent('#000000')
	})

	it('paints black, not defaultValue, while the bound field is empty (§7.2)', () => {
		const { container } = renderUI(
			<Form defaultValues={{}}>
				<ColorPicker name="color" defaultValue="#ef4444" />
			</Form>,
		)

		expect(getSlot(container, 'color-picker-button')).toHaveTextContent('#000000')
	})

	it.each([undefined, ''])(
		'takes the black swatch as the color of a required field that is %j',
		async (color) => {
			const onSubmit = vi.fn()

			const { container } = renderUI(
				<Form defaultValues={{ color }} onSubmit={onSubmit}>
					<Field name="color" required>
						<Label>Color</Label>
						<ColorPicker defaultOpen swatches={['#000000', '#ef4444']} />
					</Field>
				</Form>,
			)

			const black = screen.getByRole('radio', { name: 'Black, #000000' })

			expect(black).toBeUnchecked()

			fireEvent.click(black)

			expect(black).toBeChecked()

			await act(async () => {
				fireEvent.submit(getSlot(container, 'form'))
			})

			expect(onSubmit.mock.calls[0]?.[0]).toEqual({ color: '#000000' })
		},
	)

	it.each([undefined, ''])('paints black when the bound field goes back to %j', (empty) => {
		let actions: ReturnType<typeof useFormActions>

		function ActionsCapture() {
			actions = useFormActions()

			return null
		}

		const { container } = renderUI(
			<Form defaultValues={{ color: '#ef4444' }}>
				<ActionsCapture />
				<ColorPicker name="color" />
			</Form>,
		)

		const button = getSlot(container, 'color-picker-button')

		expect(button).toHaveTextContent('#EF4444')

		act(() => actions?.setValue('color', empty))

		expect(button).toHaveTextContent('#000000')

		act(() => actions?.setValue('color', '#3b82f6'))

		expect(button).toHaveTextContent('#3B82F6')

		act(() => actions?.reset({}))

		expect(button).toHaveTextContent('#000000')
	})

	it('marks the bound field touched when its panel closes, so a touched rule runs', () => {
		const { container } = renderUI(
			<Form<{ color?: string }>
				validateOn="touched"
				defaultValues={{}}
				validate={{ color: (v) => (v ? undefined : 'Pick a color') }}
			>
				<ColorPicker name="color" />
				<FieldProbe name="color" />
			</Form>,
		)

		const button = getSlot(container, 'color-picker-button')

		// The trigger's own toggle drives both ends. Per §10.3 the floating-ui
		// dismiss paths stay undriven; they close through the same setter.
		fireEvent.click(button)

		expect(getFieldProbe('color')).toHaveAttribute('data-touched', 'false')

		fireEvent.click(button)

		expect(getFieldProbe('color')).toHaveAttribute('data-touched', 'true')

		expect(button).toHaveAttribute('aria-invalid', 'true')
	})

	it('marks the bound field touched when the focus leaves the closed trigger', () => {
		const { container } = renderUI(
			<Form<{ color?: string }> defaultValues={{}}>
				<ColorPicker name="color" />
				<FieldProbe name="color" />
			</Form>,
		)

		const button = getSlot(container, 'color-picker-button')

		act(() => button.focus())

		act(() => button.blur())

		expect(getFieldProbe('color')).toHaveAttribute('data-touched', 'true')
	})

	it('renders a dialog trigger with a color swatch', () => {
		const { container } = renderUI(<ColorPicker defaultValue="#ef4444" />)

		const button = bySlot(container, 'color-picker-button')

		expect(button).toBeInTheDocument()

		expect(button).toHaveAttribute('aria-haspopup', 'dialog')

		expect(button).toBeCollapsed()

		expect(bySlot(container, 'color-picker-swatch')).toBeInTheDocument()
	})

	it('keeps the hex label of the trigger left to right under a right-to-left ancestor', () => {
		const { container } = renderUI(
			<div dir="rtl">
				<ColorPicker defaultValue="#ff0000" />
			</div>,
		)

		const label = inside(getSlot(container, 'color-picker-button')).getByText('#FF0000')

		expect(label.closest('[dir]')).toHaveAttribute('dir', 'ltr')
	})

	it('reports both ends of the panel open state, whatever drove them', () => {
		const onOpenChange = vi.fn()

		const { container } = renderUI(
			<ColorPicker defaultValue="#ef4444" onOpenChange={onOpenChange} />,
		)

		const button = getSlot(container, 'color-picker-button')

		expect(onOpenChange).not.toHaveBeenCalled()

		fireEvent.click(button)

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)

		// A close the consumer never drove: the shared dismiss layer.
		fireEvent.keyDown(document.body, { key: 'Escape' })

		expect(onOpenChange).toHaveBeenLastCalledWith(false)

		expect(onOpenChange).toHaveBeenCalledTimes(2)
	})

	it('opens uncontrolled from defaultOpen', () => {
		const { container } = renderUI(<ColorPicker defaultValue="#ef4444" defaultOpen />)

		expect(getSlot(container, 'color-picker-button')).toBeExpanded()

		expect(screen.getByRole('dialog')).toBeInTheDocument()
	})

	it('stays closed under a controlled open={false}, and reports the press', () => {
		const onOpenChange = vi.fn()

		const { container } = renderUI(
			<ColorPicker defaultValue="#ef4444" open={false} onOpenChange={onOpenChange} />,
		)

		const button = getSlot(container, 'color-picker-button')

		fireEvent.click(button)

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)

		expect(button).toBeCollapsed()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	// A read-only picker writes no color, so the panel that a controlled `open`
	// shows takes no input, as the DatePicker under readOnly drops its footer.
	it('shows a read-only panel under a controlled open while readOnly', () => {
		renderUI(<ColorPicker defaultValue="#ef4444" readOnly open onOpenChange={() => {}} />)

		const dialog = screen.getByRole('dialog')

		expect(inside(dialog).getByRole('textbox')).toHaveAttribute('readonly')
	})

	it('leaves the positioning wrapper free of floating-ui popup attributes', () => {
		const { container } = renderUI(<ColorPicker defaultValue="#ef4444" />)

		const button = getSlot(container, 'color-picker-button')

		fireEvent.click(button)

		const wrapper = present(button.closest('[data-slot="control"]'), 'the positioning wrapper')

		// The button hand-rolls `aria-haspopup`/`aria-expanded` and the panel
		// hand-rolls `role="dialog"`. The picker gives `useFloatingDisclosure` no role, so
		// floating-ui's `useRole` stamps nothing on this roleless wrapper. A
		// role here repeats the trigger's popup state on the element above it, so
		// two nodes report one expanded widget. Per §10.3 the real `useRole` stays
		// undriven: the double stamps `aria-describedby` alone, which is the entry
		// that fails on the unfixed source. The other four state the contract; the
		// real engine puts them on the reference, and only a browser-suite test
		// drives that.
		for (const attribute of [
			'role',
			'aria-haspopup',
			'aria-expanded',
			'aria-controls',
			'aria-describedby',
		]) {
			expect(wrapper).not.toHaveAttribute(attribute)
		}
	})
})

type PickerHarnessProps = {
	open: boolean
	initial: string | Hsva
	format: ColorFormat
	onValueChange?: (value: string | Hsva) => void
}

/**
 * The parts of `ColorPicker` that own the color, with no popover. An owner
 * adopts each emission, and `useColorState` holds the HSVA of the picker. The
 * `picker-color` slot shows that HSVA, as the trigger does. The popover mounts
 * the panel only while `open`. A real open drives floating-ui and the exit of
 * the Portal, which §10.3 bars.
 */
function PickerHarness({ open, initial, format, onValueChange }: PickerHarnessProps) {
	const [value, setValue] = useState(initial)

	const color = useColorState({
		value,
		format,
		alpha: false,
		onValueChange: (next) => {
			onValueChange?.(next)

			setValue(next)
		},
	})

	return (
		<>
			<span data-slot="picker-color">{hsvaToHex(color.hsva)}</span>
			{open && <ColorPanelView {...color} />}
		</>
	)
}

describe('ColorPicker field props', () => {
	it('marks the trigger required', () => {
		const { container } = renderUI(<ColorPicker aria-label="Brand color" required />)

		expect(getSlot(container, 'color-picker-button')).toHaveAttribute('aria-required', 'true')
	})

	it('lets required={false} win over a required Control', () => {
		const { container } = renderUI(
			<Control required>
				<ColorPicker aria-label="Brand color" required={false} />
			</Control>,
		)

		expect(getSlot(container, 'color-picker-button')).not.toHaveAttribute('aria-required')
	})

	it('puts the id on the trigger', () => {
		const { container } = renderUI(<ColorPicker aria-label="Brand color" id="brand" />)

		expect(getSlot(container, 'color-picker-button')).toHaveAttribute('id', 'brand')
	})

	it('keeps an explicit id over the Control id, and warns', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const { container } = renderUI(
			<Control id="accent">
				<ColorPicker aria-label="Brand color" id="brand" />
			</Control>,
		)

		expect(getSlot(container, 'color-picker-button')).toHaveAttribute('id', 'brand')

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('htmlFor="brand"'))
	})

	it('merges aria-describedby ahead of the Field ids', () => {
		const { container } = renderUI(
			<>
				<p id="hint">Use a dark color.</p>
				<Field>
					<Label>Brand color</Label>
					<Description>The color of the header.</Description>
					<ColorPicker aria-describedby="hint" />
				</Field>
			</>,
		)

		const ids =
			getSlot(container, 'color-picker-button').getAttribute('aria-describedby')?.split(' ') ?? []

		expect(ids[0]).toBe('hint')

		expect(ids).toHaveLength(2)
	})

	it('names the trigger from the Field label, then aria-labelledby', () => {
		const { container } = renderUI(
			<>
				<span id="theme">Theme</span>
				<Field>
					<Label>Brand color</Label>
					<ColorPicker aria-labelledby="theme" />
				</Field>
			</>,
		)

		expect(getSlot(container, 'color-picker-button')).toHaveAccessibleName('Brand color Theme')
	})

	it('names a bare trigger from aria-labelledby, with no fallback name', () => {
		const { container } = renderUI(
			<>
				<span id="theme">Theme</span>
				<ColorPicker aria-labelledby="theme" />
			</>,
		)

		const button = getSlot(container, 'color-picker-button')

		expect(button).toHaveAccessibleName('Theme')

		expect(button).not.toHaveAttribute('aria-label')
	})
})

describe('ColorPanel in a ColorPicker', () => {
	it('keeps the hue that hex drops after the panel mounts again', () => {
		const { container, rerender } = renderUI(<PickerHarness open initial="#000000" format="hex" />)

		const hue = () => getSlot<HTMLInputElement>(container, 'color-slider-input')

		fireEvent.change(hue(), { target: { value: '120' } })

		// Black has no hue in hex, so the emission does not change.
		expect(getSlot(container, 'picker-color')).toHaveTextContent('#000000')

		// A close unmounts the panel, and the next open mounts it again.
		rerender(<PickerHarness open={false} initial="#000000" format="hex" />)

		rerender(<PickerHarness open initial="#000000" format="hex" />)

		expect(hue()).toHaveValue('120')
	})

	it('gives the picker the full precision of a panel edit, and rounds only the emission', () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<PickerHarness
				open
				initial={{ h: 0, s: 0, v: 0, a: 1 }}
				format="hsva"
				onValueChange={onValueChange}
			/>,
		)

		// `#7f7f7f` is v 49.8. The rounded v 50 paints `#808080`.
		fireEvent.change(getSlot(container, 'color-hex-input'), { target: { value: '7f7f7f' } })

		expect(getSlot(container, 'picker-color')).toHaveTextContent('#7f7f7f')

		expect(onValueChange).toHaveBeenLastCalledWith({ h: 0, s: 0, v: 50, a: 1 })
	})

	// A drag surface cancels the mousedown of its press, so the press keeps the
	// focus that the drag gives. Each other part takes the focus of a press, so
	// an edited field blurs and commits first. `fireEvent` returns `false` when a
	// handler cancels the press. jsdom does not move focus on a mousedown, so the
	// browser file `color-picker-press-focus` asserts the focus.
	it('holds the press of a drag surface only', () => {
		stubEyeDropper()

		const { container } = renderUI(<ColorPanel defaultValue="#3b82f6" />)

		expect(fireEvent.mouseDown(getSlot(container, 'color-area'))).toBe(false)

		expect(fireEvent.mouseDown(getSlot(container, 'color-slider'))).toBe(false)

		for (const slot of [
			'color-eyedropper',
			'color-hex-input',
			'copy-button',
			'color-channel-input',
			'color-swatch',
			'color-panel',
		]) {
			expect(fireEvent.mouseDown(getSlot(container, slot)), slot).toBe(true)
		}
	})
})

describe('useColorState', () => {
	it('snaps back to a controlled value that the owner does not adopt (§7.2)', () => {
		const onValueChange = vi.fn()

		const { result } = renderHook(() =>
			useColorState({ value: '#ff0000', format: 'hex', alpha: false, onValueChange }),
		)

		act(() => result.current.setHsva({ h: 120, s: 100, v: 100, a: 1 }))

		expect(onValueChange).toHaveBeenCalledWith('#00ff00')

		expect(result.current.hsva).toMatchObject({ h: 0, s: 100, v: 100 })
	})

	it('keeps the hue when an adopting owner echoes a grayscale emission', () => {
		const { result } = renderHook(() => {
			const [value, setValue] = useState<string | Hsva>('#ff0000')

			return useColorState({ value, format: 'hex', alpha: false, onValueChange: setValue })
		})

		act(() => result.current.setHsva({ h: 120, s: 0, v: 100, a: 1 }))

		expect(result.current.hsva).toMatchObject({ h: 120, s: 0, v: 100 })
	})

	// On a gray, the hue does not show, but it is a channel of the hsva value.
	// The owner sets it, so it is not an echo, and the next edit keeps it.
	it('adopts a controlled hsva value that changes only a hue that does not show (§7.2)', () => {
		const onValueChange = vi.fn()

		const { result, rerender } = renderHook(
			({ value }) => useColorState({ value, format: 'hsva', alpha: false, onValueChange }),
			{ initialProps: { value: { h: 0, s: 0, v: 50, a: 1 } } },
		)

		rerender({ value: { h: 210, s: 0, v: 50, a: 1 } })

		expect(result.current.hsva.h).toBe(210)

		act(() => result.current.setHsva((prev) => ({ ...prev, s: 80 })))

		expect(onValueChange).toHaveBeenLastCalledWith({ h: 210, s: 80, v: 50, a: 1 })
	})

	it('keeps hue 360 when an adopting owner wraps the hsva emission to hue 0', () => {
		const { result } = renderHook(() => {
			const [value, setValue] = useState<string | Hsva>({ h: 120, s: 100, v: 100, a: 1 })

			const wrap = (next: string | Hsva) =>
				setValue(typeof next === 'string' ? next : { ...next, h: next.h % 360 })

			return useColorState({ value, format: 'hsva', alpha: false, onValueChange: wrap })
		})

		act(() => result.current.setHsva({ h: 360, s: 100, v: 100, a: 1 }))

		expect(result.current.hsva.h).toBe(360)
	})

	// With `alpha` off, the panel hides the alpha. A held alpha below `1` then
	// stops the match of an opaque swatch, and no edit shows the cause.
	it('pins alpha to 1 when it seeds a translucent color with alpha off', () => {
		const { result } = renderHook(() =>
			useColorState({ defaultValue: '#ff000080', format: 'hex', alpha: false }),
		)

		expect(result.current.hsva.a).toBe(1)
	})

	it('pins alpha to 1 when it adopts a translucent controlled value with alpha off', () => {
		const { result, rerender } = renderHook(
			({ value }) => useColorState({ value, format: 'hex', alpha: false }),
			{ initialProps: { value: '#ff0000' } },
		)

		rerender({ value: '#00ff0080' })

		expect(result.current.hsva).toMatchObject({ h: 120, a: 1 })
	})

	it('pins alpha to 1 when alpha switches off', () => {
		const { result, rerender } = renderHook(
			({ alpha }) => useColorState({ defaultValue: '#ff000080', format: 'hex', alpha }),
			{ initialProps: { alpha: true } },
		)

		expect(result.current.hsva.a).toBeLessThan(1)

		rerender({ alpha: false })

		expect(result.current.hsva.a).toBe(1)
	})
})

describe('ColorPicker ref', () => {
	it('gives the ref the trigger button', () => {
		const ref = createRef<HTMLButtonElement>()

		const { container } = renderUI(<ColorPicker ref={ref} />)

		expect(ref.current).toBe(getSlot(container, 'color-picker-button'))

		expect(ref.current).toBeInstanceOf(HTMLButtonElement)
	})
})

describe('ColorPicker glass marker', () => {
	it('marks the glass content with the glass marker', async () => {
		renderUI(
			<GlassProvider>
				<ColorPicker defaultOpen />
			</GlassProvider>,
		)

		const content = await vi.waitFor(() => getSlot(document.body, 'color-picker-content'))

		expect(content).toHaveAttribute('data-glass', '')

		expect(content).toHaveClass('group/glass')
	})
})
