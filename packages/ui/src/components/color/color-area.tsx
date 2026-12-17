'use client'

import type { KeyboardEvent } from 'react'
import { useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/color-panel'
import { clamp } from '../../utilities/clamp'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { AspectRatio } from '../aspect-ratio'
import { AREA_RATIO } from './color-constants'
import { colorMessages } from './color-messages'
import { useColorPanelContext } from './context'
import type { DragPosition } from './use-color-drag'
import { inDisabledFieldset, useColorDrag } from './use-color-drag'

/**
 * The 2D saturation × brightness field. X maps to saturation, Y (inverted) to
 * value, over a base painted in the current hue. Pointer-draggable and
 * arrow-key operable; `Shift` takes a coarser step. Its box is an
 * {@link AspectRatio} at {@link AREA_RATIO}, so its height follows its width.
 *
 * @remarks
 * Exposed as a single `role="slider"`: `aria-valuenow` carries saturation while
 * `aria-valuetext` announces both axes, since ARIA has no two-axis slider.
 * Arrows nudge by `1` (`10` with `Shift`); Home/End pin saturation; Page keys
 * step brightness. A key with Ctrl, Meta, or Alt is for the browser, such as
 * its history, so it moves nothing and keeps its default. Reads color from the
 * panel context, so it tracks pointer-, keyboard-, and externally-driven
 * changes alike.
 *
 * @internal
 */
export function ColorArea() {
	const intl = useIntl()

	const { hsva, setHsva, disabled, readOnly } = useColorPanelContext()

	const ref = useRef<HTMLDivElement>(null)

	const onPosition = ({ x, y }: DragPosition) =>
		setHsva((prev) => ({ ...prev, s: x * 100, v: (1 - y) * 100 }))

	const drag = useColorDrag(ref, onPosition, disabled, 'crosshair')

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (disabled || hasBrowserModifier(event)) return

		const step = event.shiftKey ? 10 : 1

		let { s, v } = hsva

		switch (event.key) {
			case 'ArrowLeft':
				s -= step
				break
			case 'ArrowRight':
				s += step
				break
			case 'ArrowUp':
				v += step
				break
			case 'ArrowDown':
				v -= step
				break
			// APG slider pattern on a 2D area: Home/End pin the x axis
			// (saturation) to its min/max; Page keys take the large step on the
			// y axis (brightness).
			case 'Home':
				s = 0
				break
			case 'End':
				s = 100
				break
			case 'PageUp':
				v += 10
				break
			case 'PageDown':
				v -= 10
				break
			default:
				return
		}

		// The fieldset walk runs only for a key that the area takes.
		if (inDisabledFieldset(event.currentTarget)) return

		event.preventDefault()

		setHsva((prev) => ({ ...prev, s: clamp(s, 0, 100), v: clamp(v, 0, 100) }))
	}

	return (
		<AspectRatio
			ref={ref}
			ratio={AREA_RATIO}
			data-slot="color-area"
			role="slider"
			tabIndex={disabled ? -1 : 0}
			aria-label={intl.formatMessage(colorMessages.area)}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={Math.round(hsva.s)}
			aria-valuetext={intl.formatMessage(colorMessages.areaValue, {
				saturation: Math.round(hsva.s) / 100,
				brightness: Math.round(hsva.v) / 100,
			})}
			aria-disabled={ariaAttr(disabled)}
			aria-readonly={ariaAttr(readOnly)}
			className={k().area.base}
			style={{ backgroundColor: `hsl(${hsva.h} 100% 50%)` }}
			onMouseDown={drag.onMouseDown}
			onPointerDown={drag.onPointerDown}
			onPointerMove={drag.onPointerMove}
			onPointerUp={drag.onPointerUp}
			onPointerCancel={drag.onPointerCancel}
			onLostPointerCapture={drag.onLostPointerCapture}
			onKeyDown={handleKeyDown}
		>
			<div aria-hidden="true" className={k().area.saturation} />
			<div aria-hidden="true" className={k().area.value} />
			<div
				data-slot="color-area-thumb"
				className={k().handle}
				style={{ left: `${hsva.s}%`, top: `${100 - hsva.v}%` }}
			/>
		</AspectRatio>
	)
}
