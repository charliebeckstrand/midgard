'use client'

import type { Dispatch, SetStateAction } from 'react'
import { createContext } from '../../core/create-context'
import type { Hsva } from './types'

export type ColorPanelContextValue = {
	/** Current color as HSVA; the panel's lossless source of truth. */
	hsva: Hsva
	/** Whether no color is chosen. `hsva` then holds the black that the panel paints. */
	empty: boolean
	/** Commit a new color; accepts a value or an updater over the previous one. */
	setHsva: Dispatch<SetStateAction<Hsva>>
	/** Whether the alpha channel is editable (drives the alpha slider and `#rrggbbaa` output). */
	alpha: boolean
	disabled: boolean
	/** Whether the panel shows its color and takes no change. The parts stay focusable. */
	readOnly: boolean
}

/**
 * Provides the live color and its setter from `<ColorPanel>` to the area,
 * sliders, inputs, swatches, and eyedropper.
 */
export const [ColorPanelContext, useColorPanelContext] =
	createContext<ColorPanelContextValue>('ColorPanel')
