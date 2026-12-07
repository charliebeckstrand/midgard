import { omote } from '../../../recipes/kiso/omote'
import { classNames } from '../../helpers/class-stops'

/**
 * The three glass surfaces of `omote`: the popover glass, the glass of a modal
 * panel, and the flat panel under the `surfaces-glass` variant, which paints
 * glass before hydration. The flat panel reads the variant only while the root
 * has the `surfaces-glass` class, so the caller holds that class.
 */
const surfaces = {
	popover: omote.glass,
	panel: omote.panel.axis.glass,
	'flat panel under surfaces-glass': omote.panel.axis.flat,
} as const

/** The name of each glass surface. */
export const glassSurfaces = Object.keys(surfaces) as (keyof typeof surfaces)[]

/**
 * Renders a box with the classes of the glass surface `name`, and a child that
 * paints the `--surface-fill` of the box, as a sticky Grid cell does. Returns
 * the computed fill of each. The box goes before the function returns.
 *
 * @param name - The glass surface.
 * @returns The computed `background-color` of the box and of the child.
 */
export function glassFill(name: keyof typeof surfaces): { box: string; child: string } {
	const box = document.createElement('div')

	box.className = classNames([surfaces[name]]).join(' ')

	const child = document.createElement('div')

	child.style.backgroundColor = 'var(--surface-fill)'

	box.append(child)

	document.body.append(box)

	const fill = {
		box: getComputedStyle(box).backgroundColor,
		child: getComputedStyle(child).backgroundColor,
	}

	box.remove()

	return fill
}

/**
 * The computed fill of `bg.surface`, the opaque surface fill of the mode. The
 * box goes before the function returns.
 */
export function surfaceFill(): string {
	const box = document.createElement('div')

	box.className = classNames([omote.bg.surface]).join(' ')

	document.body.append(box)

	const fill = getComputedStyle(box).backgroundColor

	box.remove()

	return fill
}
