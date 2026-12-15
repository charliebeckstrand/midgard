import { describe, expect, it, onTestFinished } from 'vitest'
import { liveLayers } from '../../utilities/live-layer'

describe('liveLayers', () => {
	it('gives each marked layer in document order, hidden or with a value', () => {
		const host = document.createElement('div')

		host.innerHTML = [
			'<section id="first" data-live-layer=""></section>',
			'<section id="unmarked"></section>',
			'<section id="hidden" data-live-layer hidden></section>',
			'<section id="named" data-live-layer="toasts"></section>',
		].join('')

		document.body.append(host)

		onTestFinished(() => host.remove())

		expect(liveLayers().map((layer) => layer.id)).toEqual(['first', 'hidden', 'named'])
	})
})
