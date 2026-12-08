'use client'

import { useGlass } from '../../primitives/glass/context'
import type { ControlVariant } from './context'
import { useControl } from './context'

/**
 * The surface of a control: the variant of the enclosing Control. Without one,
 * a control in a glass overlay paints no fill, so it takes `outline`, and any
 * other takes `default`. The triggers of Listbox, Combobox, DatePicker, and
 * ColorPicker read it. A field that draws its own frame reads
 * {@link useControlVariant}, which takes `glass` in a GlassProvider.
 *
 * @internal
 */
export function useControlSurface(): ControlVariant {
	const control = useControl()

	const glass = useGlass()

	return control?.variant ?? (glass ? 'outline' : 'default')
}
