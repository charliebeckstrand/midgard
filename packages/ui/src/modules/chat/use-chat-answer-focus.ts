import { useRef } from 'react'
import { focusFromInput } from '../../primitives/focus/focus-from-input'

/**
 * Moves the focus from an ask to the element that shows its answer.
 *
 * @remarks
 * The owner writes the answer, so the ask unmounts in a later render, which
 * can come after an await. A control of the ask can hold the focus at the
 * answer. Then the element that shows the answer takes the focus when it
 * mounts, so the focus does not fall to the body (WCAG 2.4.3). When the reader moved
 * the focus before the answer came back, the focus stays there.
 *
 * Put `askRef` on the ask, call `answered` before the answer goes to the
 * owner, and put `answerRef` on the element that shows the answer.
 *
 * @internal
 */
export function useChatAnswerFocus() {
	const askRef = useRef<HTMLDivElement>(null)

	// Set when an answer leaves a control of the ask that holds the focus.
	const handOff = useRef(false)

	const answered = () => {
		handOff.current = askRef.current?.contains(document.activeElement) ?? false
	}

	// Runs when the element mounts, which is the commit that removed the ask.
	const answerRef = (node: HTMLElement | null) => {
		if (node === null || !handOff.current) return

		handOff.current = false

		const active = document.activeElement

		if (active !== null && active !== document.body) return

		focusFromInput(node)
	}

	return { askRef, answered, answerRef }
}
