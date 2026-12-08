import type { ClientRect, Modifier } from '@dnd-kit/core'
import type { Transform } from '@dnd-kit/utilities'

/**
 * Clamps `transform` so `rect` stays inside `bounding` on both axes. Lifted from
 * `@dnd-kit/modifiers`' internal `restrictToBoundingRect`.
 *
 * @internal
 */
export function clampToBoundingRect(
	transform: Transform,
	rect: ClientRect,
	bounding: ClientRect,
): Transform {
	const clamped = { ...transform }

	if (rect.top + transform.y <= bounding.top) {
		clamped.y = bounding.top - rect.top
	} else if (rect.bottom + transform.y >= bounding.top + bounding.height) {
		clamped.y = bounding.top + bounding.height - rect.bottom
	}

	if (rect.left + transform.x <= bounding.left) {
		clamped.x = bounding.left - rect.left
	} else if (rect.right + transform.x >= bounding.left + bounding.width) {
		clamped.x = bounding.left + bounding.width - rect.right
	}

	return clamped
}

/**
 * dnd-kit modifier that keeps a drag within its parent element: the dragged
 * node can't be pulled past either end of its container. The Grid row manager
 * holds a group zone in its list with it, and a reorderable `List` holds a
 * dragged row in its box.
 * Mirrors `@dnd-kit/modifiers`' `restrictToParentElement`.
 *
 * @internal
 */
export const restrictToParentElement: Modifier = ({
	containerNodeRect,
	draggingNodeRect,
	transform,
}) => {
	if (!draggingNodeRect || !containerNodeRect) return transform

	return clampToBoundingRect(transform, draggingNodeRect, containerNodeRect)
}
