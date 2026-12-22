import { useCallback, useRef } from 'react'
import { focusFromInput } from '../../primitives/focus/focus-from-input'

/**
 * Moves the focus from an ask to the element that shows its answer.
 *
 * @remarks
 * The owner writes the answer, so the ask unmounts in a later render, which
 * can come after an await. A control of the ask can hold the focus at the
 * answer, or when the ask unmounts. The owner can also end an ask that the
 * reader did not answer. Then the element that takes the place of the ask gets
 * the focus, so the focus does not fall to the body (WCAG 2.4.3). When the
 * reader moved the focus before the ask unmounts, the focus stays there.
 *
 * Put `askRef` on the ask, and call `answered` before the answer goes to the
 * owner. Put `answerRef` on the element that shows the answer, in the commit
 * that removes the ask.
 *
 * @internal
 */
export function useChatAnswerFocus() {
	const ask = useRef<HTMLDivElement>(null)

	// Set when an answer or the unmount of the ask finds the focus in the ask.
	const handOff = useRef(false)

	// Stable, so that its cleanup runs only at the unmount of the ask. React
	// runs the cleanup before it removes the node, so a control still has the focus.
	const askRef = useCallback((node: HTMLDivElement) => {
		ask.current = node

		return () => {
			ask.current = null

			if (node.contains(document.activeElement)) handOff.current = true
		}
	}, [])

	const answered = () => {
		handOff.current = ask.current?.contains(document.activeElement) ?? false
	}

	// Runs in the commit that removed the ask.
	const answerRef = (node: HTMLElement | null) => {
		if (node === null || !handOff.current) return

		handOff.current = false

		const active = document.activeElement

		if (active !== null && active !== document.body) return

		focusFromInput(node)
	}

	return { askRef, answered, answerRef }
}
