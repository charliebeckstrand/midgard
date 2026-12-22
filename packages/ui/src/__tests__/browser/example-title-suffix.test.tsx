import { expect, it } from 'vitest'
import { ExampleFrame } from '../../docs/kit/example/example.tsx'
import { RemountButton } from '../../docs/kit/example/example-remount.tsx'
import type { ExampleMeta } from '../../docs/plugin/examples.ts'
import { getSlot, renderUI } from '../helpers'

const META: ExampleMeta = {
	title: 'Playground',
	id: 'playground',
	files: [],
	code: () => new Promise(() => {}),
}

// The Reset of a playground shows at the first pick, so it must not move the frame.
it('keeps the place of the instance when the title gets a button', () => {
	const frame = (shown: boolean) => (
		<ExampleFrame
			meta={META}
			titleSuffix={shown && <RemountButton kind="reset" onRemount={() => {}} />}
		>
			<span>Instance</span>
		</ExampleFrame>
	)

	const { container, rerender } = renderUI(frame(false))

	const top = () => getSlot(container, 'example-instance').getBoundingClientRect().top

	const before = top()

	rerender(frame(true))

	expect(container.querySelector('h2 + div button')).toHaveTextContent('Reset')

	expect(top()).toBe(before)
})
