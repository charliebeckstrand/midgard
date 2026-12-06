'use client'

import { type ChangeEvent, type KeyboardEvent, useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { holdTouchScroll } from '../../primitives/touch/touch-axis-intent'
import { k } from '../../recipes/kata/color-panel'
import { clamp } from '../../utilities/clamp'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { pct } from '../../utilities/pct'
import { colorMessages } from './color-messages'
import { hsvaToHex } from './color-utilities'
import { useColorPanelContext } from './context'
import { type DragPosition, useColorDrag } from './use-color-drag'

type ColorSliderProps = {
	/** `hue` rides the `0-360` wheel; `alpha` rides the `0-1` transparency track. */
	channel: 'hue' | 'alpha'
}

/**
 * A single-axis track for either hue or alpha, sharing the panel's drag +
 * keyboard model.
 *
 * @remarks
 * A native `<input type="range">` covers the track and holds the focus, the
 * keys, and the slider semantics. The input lets the pointer through, so the
 * track keeps the drag. The input has the same box as the track, so the drag
 * measures the input and focuses it on a press. The track drags along the
 * inline axis only, so a vertical swipe of a finger on it scrolls the page.
 *
 * @internal
 */
export function ColorSlider({ channel }: ColorSliderProps) {
	const intl = useIntl()

	const { hsva, setHsva, disabled, readOnly } = useColorPanelContext()

	const ref = useRef<HTMLInputElement>(null)

	const isHue = channel === 'hue'
	const max = isHue ? 360 : 1
	const value = isHue ? hsva.h : hsva.a

	const setValue = (next: number) => {
		const clamped = clamp(next, 0, max)

		setHsva((prev) => (isHue ? { ...prev, h: clamped } : { ...prev, a: clamped }))
	}

	const onPosition = ({ x }: DragPosition) => setValue(x * max)

	const drag = useColorDrag(ref, onPosition, disabled, 'pointer', 'horizontal')

	// The native keys step by `step` only, and the Page keys of a range input
	// differ by browser. This handler keeps the Shift step and the Page step. A key
	// with Ctrl, Meta, or Alt goes to the browser, and the input keeps its native default.
	const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (disabled || hasBrowserModifier(event)) return

		// APG slider pattern: Page keys take the large step regardless of Shift.
		const pageStep = isHue ? 10 : 0.1

		const arrowStep = isHue ? 1 : 0.01

		const step = event.shiftKey ? pageStep : arrowStep

		let next = value

		switch (event.key) {
			case 'ArrowLeft':
			case 'ArrowDown':
				next = value - step
				break
			case 'ArrowRight':
			case 'ArrowUp':
				next = value + step
				break
			case 'PageDown':
				next = value - pageStep
				break
			case 'PageUp':
				next = value + pageStep
				break
			case 'Home':
				next = 0
				break
			case 'End':
				next = max
				break
			default:
				return
		}

		event.preventDefault()

		setValue(next)
	}

	// An assistive-technology increment changes the value with no key event.
	const handleChange = (event: ChangeEvent<HTMLInputElement>) =>
		setValue(Number(event.target.value))

	// Transparent-to-opaque gradient for the alpha track ends on the current
	// color at full opacity.
	const opaque = hsvaToHex({ ...hsva, a: 1 })

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: a press guard for the drag. The range input inside holds the focus, the keys, and the slider semantics.
		<div
			ref={holdTouchScroll}
			data-slot="color-slider"
			data-channel={channel}
			className={cn(k().track.base, isHue ? k().hue : k().checkerboard)}
			onMouseDown={drag.onMouseDown}
			onPointerDown={drag.onPointerDown}
			onPointerMove={drag.onPointerMove}
			onPointerUp={drag.onPointerUp}
			onPointerCancel={drag.onPointerCancel}
			onLostPointerCapture={drag.onLostPointerCapture}
		>
			{!isHue && (
				<div
					aria-hidden="true"
					className="absolute inset-0 rounded-full"
					style={{ backgroundImage: `linear-gradient(to right, transparent, ${opaque})` }}
				/>
			)}
			<input
				ref={ref}
				type="range"
				data-slot="color-slider-input"
				min={0}
				max={max}
				step={isHue ? 1 : 0.01}
				value={isHue ? Math.round(value) : Math.round(value * 100) / 100}
				disabled={disabled}
				// A native range input ignores `readonly`. The panel refuses the write,
				// and React holds the value of the input.
				aria-readonly={ariaAttr(readOnly)}
				aria-label={intl.formatMessage(isHue ? colorMessages.hue : colorMessages.alpha)}
				aria-valuetext={
					isHue
						? intl.formatNumber(Math.round(value), {
								style: 'unit',
								unit: 'degree',
								unitDisplay: 'narrow',
							})
						: intl.formatNumber(Math.round(value * 100) / 100, { style: 'percent' })
				}
				className={k().track.input}
				onKeyDown={handleKeyDown}
				onChange={handleChange}
			/>
			<div
				data-slot="color-slider-thumb"
				className={cn(k().handle, 'top-1/2')}
				style={{ left: `${pct(value, 0, max)}%` }}
			/>
		</div>
	)
}
