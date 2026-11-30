import { useEffect, useEffectEvent } from 'react'

/**
 * Calls `onLost` when the instance in `area` removes the element that had the
 * focus, and the focus thus goes to the body. An example of a close or a
 * delete removes the control that the reader used, such as the close button of
 * an alert. The frame then gives the focus to Reset, so the example holds no
 * focus code of its own (WCAG 2.4.3).
 *
 * The observer runs after the commit that removes the element, and after its
 * layout effects. Thus a component that moves the focus itself in that commit,
 * such as an alert with `returnFocusTo`, keeps its focus.
 */
export function useRemountFocus(
	area: HTMLElement | null,
	enabled: boolean,
	onLost: () => void,
): void {
	const lost = useEffectEvent(onLost)

	useEffect(() => {
		if (!enabled || area === null) return

		// The element in the instance that had the focus last.
		let last: Element | null = null

		const onFocusIn = (event: FocusEvent) => {
			last = event.target instanceof Element ? event.target : null
		}

		// The focus went to an element outside the instance, so a later removal
		// does not take it back.
		const onFocusOut = (event: FocusEvent) => {
			if (event.relatedTarget !== null && !area.contains(event.relatedTarget as Node)) last = null
		}

		const observer = new MutationObserver(() => {
			if (last === null || last.isConnected) return

			last = null

			if (document.activeElement === null || document.activeElement === document.body) lost()
		})

		area.addEventListener('focusin', onFocusIn)

		area.addEventListener('focusout', onFocusOut)

		observer.observe(area, { childList: true, subtree: true })

		return () => {
			area.removeEventListener('focusin', onFocusIn)

			area.removeEventListener('focusout', onFocusOut)

			observer.disconnect()
		}
	}, [area, enabled])
}
