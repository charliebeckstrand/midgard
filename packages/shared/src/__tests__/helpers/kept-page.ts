import { renderHook } from '@testing-library/react'
import type { ActivityProps, ReactNode } from 'react'
import { Activity, createElement } from 'react'

/**
 * Renders `hook` and `children` in a page that Next keeps after a navigation,
 * as Cache Components does. `leave` hides the page, and `comeBack` shows it
 * again.
 */
export function renderKeptPage<Value>(hook: () => Value, children?: ReactNode) {
	let mode: ActivityProps['mode'] = 'visible'

	const { result, rerender } = renderHook(hook, {
		wrapper: (props) =>
			// The later arguments give the children, which the props type requires.
			createElement(Activity, { mode } as ActivityProps, props.children, children),
	})

	const show = (next: typeof mode) => {
		mode = next

		rerender()
	}

	return { result, leave: () => show('hidden'), comeBack: () => show('visible') }
}
