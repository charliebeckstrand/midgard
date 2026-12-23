import { expect, it } from 'vitest'
import { Frame } from '../../docs/kit/example/example.tsx'
import { RemountButton } from '../../docs/kit/example/example-remount.tsx'
import { getSlot, renderUI } from '../helpers'
import { FRAME } from '../helpers/example-frame'

// The Reset of a playground shows at the first pick, so it must not move the frame.
it('keeps the place of the instance when the title gets a button', () => {
	const frame = (shown: boolean) => (
		<Frame {...FRAME} titleSuffix={shown && <RemountButton kind="reset" onRemount={() => {}} />}>
			<span>Instance</span>
		</Frame>
	)

	const { container, rerender } = renderUI(frame(false))

	const top = () => getSlot(container, 'example-instance').getBoundingClientRect().top

	const before = top()

	rerender(frame(true))

	expect(container.querySelector('h2 + div button')).toHaveTextContent('Reset')

	expect(top()).toBe(before)
})
