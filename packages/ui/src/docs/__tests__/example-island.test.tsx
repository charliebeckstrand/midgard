import { act, fireEvent, screen } from '@testing-library/react'
import { StrictMode, memo, useEffect } from 'react'
import { createContext } from 'ui/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { attach } from '../../__tests__/helpers/attach.ts'
import { installControlledObserver } from '../../__tests__/helpers/controlled-intersection.ts'
import { deferred } from '../../__tests__/helpers/deferred.ts'
import { hydrate, serverMarkup } from '../../__tests__/helpers/hydrate.tsx'
import { renderUI } from '../../__tests__/helpers/render-ui.tsx'
import { setupUser } from '../../__tests__/helpers/setup-user.ts'
import { stubIdle } from '../../__tests__/helpers/stub-idle.ts'
import { ExampleFrame } from '../kit/example/example.tsx'
import { ExampleIsland } from '../kit/example/example-island.tsx'
import type { ExampleCode } from '../plugin/examples.ts'

// A page of the build hydrates one example at a time. An example that waits
// shows its server HTML, and it hydrates when its turn comes or when the
// reader uses it.

const [LabelContext, useLabel] = createContext<string>('Label', { default: 'Press' })

/** The examples that hydrated, in order. */
let hydrated: string[] = []

beforeEach(() => {
	hydrated = []
})

type DemoProps = { name: string; onPress?: (name: string) => void }

function Demo({ name, onPress }: DemoProps) {
	useEffect(() => {
		if (!hydrated.includes(name)) hydrated.push(name)
	}, [name])

	return (
		<button type="button" onClick={() => onPress?.(name)}>
			{useLabel()} {name}
		</button>
	)
}

/** An example that a render of the page with the same props does not reach, so only its turn hydrates it. */
const Example = memo(function Example(props: DemoProps) {
	return (
		<ExampleIsland>
			<Demo {...props} />
		</ExampleIsland>
	)
})

const NAMES = ['one', 'two', 'three']

type PageProps = { names?: string[]; label?: string; onPress?: (name: string) => void }

function Page({ names = NAMES, label = 'Press', onPress }: PageProps) {
	return (
		<LabelContext value={label}>
			{names.map((name) => (
				<Example key={name} name={name} onPress={onPress} />
			))}
		</LabelContext>
	)
}

/** The page in strict mode at the root, as `entry.client.tsx` renders the docs. */
const page = (props: PageProps = {}) => (
	<StrictMode>
		<Page {...props} />
	</StrictMode>
)

/**
 * Hydrates the page of the build. No idle callback runs and no example is in
 * view until the case says so. `atStart` runs before React hydrates a part.
 */
async function openPage(onPress?: (name: string) => void, atStart?: () => void) {
	const container = attach(serverMarkup(page()))

	const observer = installControlledObserver()

	const idle = stubIdle()

	const buttons = screen.getAllByRole('button')

	const hydration = await act(async () => {
		const started = hydrate(container, page({ onPress }))

		atStart?.()

		return started
	})

	return { ...hydration, observer, idle, buttons }
}

describe('ExampleIsland', () => {
	it('shows each example at once in a render that does not hydrate', () => {
		installControlledObserver()

		renderUI(page())

		expect(hydrated).toEqual(NAMES)
	})

	it('hydrates the examples out of view one at a time, each in idle time of its own', async () => {
		const { observer, idle } = await openPage()

		expect(hydrated).toEqual([])

		observer.report(false)

		for (const count of [1, 2, 3]) {
			await act(async () => idle.run())

			expect(hydrated).toEqual(NAMES.slice(0, count))
		}
	})

	it('hydrates the examples near the view first, in no idle time', async () => {
		const { observer, idle } = await openPage()

		await act(async () => observer.report(true))

		expect(hydrated).toEqual(NAMES)

		expect(idle.request).not.toHaveBeenCalled()
	})

	it('hydrates an example that waits on the first press, and handles the press', async () => {
		const onPress = vi.fn()

		const { buttons } = await openPage(onPress)

		await setupUser().click(screen.getByRole('button', { name: 'Press two' }))

		expect(onPress).toHaveBeenCalledExactlyOnceWith('two')

		expect(hydrated).toEqual(['two'])

		expect(screen.getAllByRole('button')).toEqual(buttons)
	})

	it('handles a press that comes before React hydrates the page', async () => {
		const onPress = vi.fn()

		await openPage(onPress, () =>
			fireEvent.click(screen.getByRole('button', { name: 'Press two' })),
		)

		expect(onPress).toHaveBeenCalledExactlyOnceWith('two')

		expect(hydrated).toEqual(['two'])
	})

	it('keeps the server HTML of an example that waits when a context above it changes', async () => {
		const { root, buttons, onRecoverableError } = await openPage()

		await act(async () => root.render(page({ label: 'Push' })))

		expect(screen.getAllByRole('button')).toEqual(buttons)

		expect(buttons.map((button) => button.textContent)).toEqual(NAMES.map((name) => `Push ${name}`))

		expect(onRecoverableError).not.toHaveBeenCalled()
	})

	it('hydrates the other examples when the next one leaves the page', async () => {
		const { root, observer, idle } = await openPage()

		observer.report(false)

		await act(async () => root.render(page({ names: ['two', 'three'] })))

		expect(hydrated).toEqual([])

		for (const _ of NAMES) await act(async () => idle.run())

		expect(hydrated).toEqual(['two', 'three'])
	})

	it('hydrates the other examples when an example leaves the page in its turn', async () => {
		const { root, observer, idle } = await openPage()

		observer.report(false)

		await act(async () => {
			idle.run()

			root.render(page({ names: ['two', 'three'] }))
		})

		for (const _ of NAMES) await act(async () => idle.run())

		expect(hydrated).toEqual(['two', 'three'])
	})
})

describe('ExampleFrame', () => {
	it('hydrates its example in its turn', async () => {
		const meta = {
			title: 'Basic',
			id: 'basic',
			files: [],
			code: () => deferred<ExampleCode>().promise,
		}

		const frame = (
			<ExampleFrame meta={meta}>
				<Demo name="frame" />
			</ExampleFrame>
		)

		const observer = installControlledObserver()

		stubIdle()

		await act(async () => hydrate(attach(serverMarkup(frame)), frame))

		expect(hydrated).toEqual([])

		await act(async () => observer.report(true))

		expect(hydrated).toEqual(['frame'])
	})
})
