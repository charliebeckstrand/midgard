import { beforeEach, describe, expect, it } from 'vitest'
import { observeScrollExtent } from '../../hooks/observe-scroll-extent'
import { attach } from '../helpers'
import type { ResizeObserverStub } from '../helpers/stub-resize-observer'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

/** A scroll container with `count` children. */
function makeNode(count: number): HTMLElement {
	const node = attach(document.createElement('div'))

	for (let index = 0; index < count; index++) node.append(document.createElement('p'))

	return node
}

describe('observeScrollExtent', () => {
	let observers: ResizeObserverStub[]

	beforeEach(() => {
		observers = stubResizeObserver()
	})

	it('observes the node and each direct child', () => {
		const node = makeNode(2)

		observeScrollExtent(node, () => {})

		expect(observers[0]?.targets).toEqual([node, ...node.children])
	})

	it('observes a child that is added after the call', async () => {
		const node = makeNode(1)

		observeScrollExtent(node, () => {})

		const added = node.appendChild(document.createElement('p'))

		// The mutation observer reports in a microtask.
		await Promise.resolve()

		expect(observers[0]?.targets).toEqual([node, ...node.children])

		expect(observers[0]?.targets).toContain(added)
	})

	it('stops the resize and the mutation observers', async () => {
		const node = makeNode(1)

		const stop = observeScrollExtent(node, () => {})

		stop()

		expect(observers[0]?.targets).toEqual([])

		node.append(document.createElement('p'))

		await Promise.resolve()

		expect(observers[0]?.targets).toEqual([])
	})
})
