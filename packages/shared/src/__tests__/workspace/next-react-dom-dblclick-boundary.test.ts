// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

// `next` bundles its own copies of `react-dom`, and the app routes run on
// them. The patch of `next` (`pnpm-workspace.yaml`) changes each copy. A root
// on the document then puts its `dblclick` listeners on its root element. The
// patch of `react-dom` does the same for the package
// (`react-double-click.test.tsx` of `ui`). The test finds each bundle that adds
// the listeners of a root. Thus a bump of `next` fails here when it drops a
// hunk or adds a bundle.

const nextRequire = createRequire(import.meta.url)

/** The `dist/compiled` folder of the `next` that this package resolves. */
const compiled = join(dirname(nextRequire.resolve('next/package.json')), 'dist', 'compiled')

/** Each bundle of `next` that adds the event listeners of a root. */
const bundles = readdirSync(compiled)
	.filter((name) => name.startsWith('react-dom') && existsSync(join(compiled, name, 'cjs')))
	.flatMap((name) =>
		readdirSync(join(compiled, name, 'cjs')).map((file) => join(compiled, name, 'cjs', file)),
	)
	.filter((path) => readFileSync(path, 'utf8').includes('function addTrappedEventListener('))
	.map((path) => ({ name: relative(compiled, path), path }))

/** The React of the bundle at `path`, from the same folder set of `next`. */
function readReact(path: string): typeof import('react') {
	const experimental = path.includes('react-dom-experimental')

	return nextRequire(`next/dist/compiled/react${experimental ? '-experimental' : ''}`)
}

/**
 * Runs `mount` while a spy records each listener that is added, and gives the
 * nodes that got a `dblclick` listener.
 */
function dblclickTargets<T>(mount: () => T) {
	const add = vi.spyOn(EventTarget.prototype, 'addEventListener')

	const result = mount()

	const targets = add.mock.calls.flatMap(([type], index) =>
		type === 'dblclick' ? [add.mock.contexts[index]] : [],
	)

	add.mockRestore()

	return { result, targets }
}

/** Sends a `dblclick` that bubbles from `target`. */
function sendDblclick(target: EventTarget) {
	target.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
}

describe('the patch of next for dblclick', () => {
	it('finds the bundles of react-dom in next', () => {
		expect(bundles.length).toBeGreaterThan(0)
	})

	describe.each(bundles)('$name', ({ path }) => {
		const client: typeof import('react-dom/client') = nextRequire(path)

		const { createElement } = readReact(path)

		it('puts the dblclick listeners of a root on the document on the root element', async () => {
			const doc = document.implementation.createHTMLDocument('')

			doc.body.innerHTML = '<button type="button">Day</button>'

			const onDoubleClick = vi.fn()

			const { result: root, targets } = dblclickTargets(() =>
				client.hydrateRoot(
					doc,
					createElement(
						'html',
						null,
						createElement('head'),
						createElement(
							'body',
							null,
							createElement('button', { type: 'button', onDoubleClick }, 'Day'),
						),
					),
					{ onRecoverableError: () => {} },
				),
			)

			expect(targets.length).toBeGreaterThan(0)

			expect(targets.every((target) => target === doc.documentElement)).toBe(true)

			const button = doc.querySelector('button')

			expect(button).not.toBeNull()

			await vi.waitFor(() => {
				if (button) sendDblclick(button)

				expect(onDoubleClick).toHaveBeenCalled()
			})

			root.unmount()
		})

		it('keeps the dblclick listeners of a root on an element on that element', async () => {
			const container = document.createElement('div')

			document.body.append(container)

			const onDoubleClick = vi.fn()

			const { result: root, targets } = dblclickTargets(() => client.createRoot(container))

			root.render(createElement('button', { type: 'button', onDoubleClick }, 'Day'))

			expect(targets.length).toBeGreaterThan(0)

			expect(targets.every((target) => target === container)).toBe(true)

			await vi.waitFor(() => {
				const button = container.querySelector('button')

				expect(button).not.toBeNull()

				if (button) sendDblclick(button)

				expect(onDoubleClick).toHaveBeenCalled()
			})

			root.unmount()

			container.remove()
		})
	})
})
