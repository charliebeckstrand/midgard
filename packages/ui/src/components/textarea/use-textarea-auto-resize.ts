'use client'

import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { measureContentBox } from '../../utilities/measure-box'

/**
 * Whether CSS sizes `textarea` to its content (`field-sizing: content`). A
 * browser without the property, a headless field with no recipe classes, and
 * a host that sets `field-sizing: fixed` read `false`.
 *
 * @fallback field-sizing until floor
 * @internal
 */
function isContentSized(textarea: HTMLTextAreaElement): boolean {
	return getComputedStyle(textarea).fieldSizing === 'content'
}

/**
 * Set the height of a textarea to the height of its content.
 *
 * @remarks The `auto` reset lets the `rows` height be the floor, so the field
 * never gets smaller than `rows` lines. A `max-height` on the element stops the
 * growth, and the field then scrolls. A field without layout, such as a field
 * in a closed panel, keeps its height until it gets a width.
 *
 * @internal
 */
function fitTextarea(textarea: HTMLTextAreaElement): void {
	if (textarea.clientWidth === 0) return

	textarea.style.height = 'auto'

	const style = getComputedStyle(textarea)

	const edge =
		style.boxSizing === 'border-box'
			? Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.borderBottomWidth)
			: -(Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom))

	textarea.style.height = `${textarea.scrollHeight + edge}px`
}

/**
 * Keep the height of a textarea equal to the height of its content while
 * `enabled` is true.
 *
 * @remarks The hook fits the field on each `input` event. It also fits the
 * field before paint after a render that changed its text or its `rows`. A
 * controlled write is such a render, and it sends no `input` event.
 *
 * The hook also fits the field when its content box changes for a cause other
 * than the hook. A new width changes the line wraps. A new `size` or density
 * scope changes the padding and the text size. The resize observer ignores a
 * change that comes from a height write of the hook. It defers the fit by one
 * frame, so the fit does not start a resize-observer loop.
 *
 * After a native reset of the form, the hook fits the field in the next frame.
 * The browser restores the value after the `reset` event. When `enabled`
 * becomes false, the hook removes the inline height.
 *
 * The hook does nothing while CSS sizes the field to its content, which the
 * recipe of the field does with `field-sizing: content` (`autoResize` in the
 * Textarea kata). Safari below 26.2 and Firefox do not support the property.
 *
 * @internal
 */
export function useTextareaAutoResize(
	ref: RefObject<HTMLTextAreaElement | null>,
	enabled: boolean,
): void {
	// The text and the rows of the last fit, or `null` when no fit holds.
	const fitted = useRef<{ value: string; rows: number } | null>(null)

	// Whether the script fits the field: the hook is on, and CSS does not size
	// the field to its content. The effect below reads the style once for the
	// mount, so a render reads no style.
	const scripted = useRef(false)

	useLayoutEffect(() => {
		const textarea = ref.current

		if (!enabled || !textarea || isContentSized(textarea)) return

		scripted.current = true

		const fit = () => {
			fitted.current = { value: textarea.value, rows: textarea.rows }

			fitTextarea(textarea)
		}

		let frame = 0

		const deferFit = () => {
			cancelAnimationFrame(frame)

			frame = requestAnimationFrame(fit)
		}

		// The first fit comes before the observer reads its start, so the start
		// holds the box of the fit. A fit can remove a scrollbar and widen the box.
		fit()

		// The content box and the inline height at the last observation. A new
		// inline height is a write of the hook (or a drag of the resize handle), so
		// the change it causes needs no fit. A change with the same inline height
		// comes from the layout or the styles.
		let width = textarea.clientWidth
		let box = measureContentBox(textarea).height
		let inline = textarea.style.height

		const observer = new ResizeObserver(([entry]) => {
			const next = entry?.contentRect.height ?? 0

			const resized =
				textarea.clientWidth !== width || (next !== box && textarea.style.height === inline)

			width = textarea.clientWidth
			box = next
			inline = textarea.style.height

			if (resized) deferFit()
		})

		const form = textarea.form

		textarea.addEventListener('input', fit)

		form?.addEventListener('reset', deferFit)

		observer.observe(textarea)

		return () => {
			textarea.removeEventListener('input', fit)

			form?.removeEventListener('reset', deferFit)

			observer.disconnect()

			cancelAnimationFrame(frame)

			textarea.style.height = ''

			fitted.current = null

			scripted.current = false
		}
	}, [ref, enabled])

	// After each render, fit when the text or the rows differ from the last fit.
	// It comes after the effect above, so the first render reads its decision.
	useLayoutEffect(() => {
		const textarea = ref.current

		if (
			!scripted.current ||
			!textarea ||
			(textarea.value === fitted.current?.value && textarea.rows === fitted.current.rows)
		)
			return

		fitted.current = { value: textarea.value, rows: textarea.rows }

		fitTextarea(textarea)
	})
}
