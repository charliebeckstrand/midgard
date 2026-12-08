'use client'

import type { LucideProps } from 'lucide-react'
import type { ReactElement } from 'react'
import { cloneElement, use } from 'react'
import { cn } from '../../core/cn'
import { GlyphIconsContext } from './context'
import type { GlyphIconName } from './types'

/** Props for {@link GlyphSlot}: the icon `name`, its Lucide default as `children`, and the props of the glyph. */
type GlyphSlotProps = Omit<LucideProps, 'name'> & { name: GlyphIconName; children: ReactElement }

/**
 * The client part of {@link Glyph}. It draws the icon that
 * `<UIProvider icons>` registers for `name`, or its `children`, the Lucide
 * default.
 *
 * A registered icon gets the props of the glyph, less the drawing props of
 * Lucide: `size`, `color`, `strokeWidth`, `absoluteStrokeWidth`, and
 * `nonScalingStroke`. They tune a Lucide stroke, and the icon of an app draws
 * in its own way. Its own `className` comes first, so a class of the call site
 * wins a conflict, and its own `style` merges under the style of the call
 * site.
 *
 * @internal
 */
export function GlyphSlot({
	name,
	children,
	size: _size,
	color: _color,
	strokeWidth: _strokeWidth,
	absoluteStrokeWidth: _absoluteStrokeWidth,
	nonScalingStroke: _nonScalingStroke,
	...props
}: GlyphSlotProps): ReactElement {
	const icon = use(GlyphIconsContext)[name]

	if (icon === undefined) return children

	return cloneElement(icon, {
		...props,
		className: cn(icon.props.className, props.className),
		style: icon.props.style || props.style ? { ...icon.props.style, ...props.style } : undefined,
	})
}
