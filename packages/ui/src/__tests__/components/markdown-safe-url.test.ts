// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { safeUrl } from '../../components/markdown/markdown-safe-url'

/** The scheme gate of a Markdown link or image destination. */
describe('safeUrl', () => {
	it.for([
		['https://example.com', false, 'https://example.com'],
		['HTTPS://example.com', false, 'HTTPS://example.com'],
		['Mailto:a@b.example', false, 'Mailto:a@b.example'],
		['/docs', false, '/docs'],
		['#top', false, '#top'],
		['//cdn.example/a.png', false, '//cdn.example/a.png'],
		['telnet://example.com', false, undefined],
		['https-evil:payload', false, undefined],
		['ms-settings:display', false, undefined],
		['JAVASCRIPT:alert(1)', false, undefined],
		[' javascript:alert(1)', false, undefined],
		['data:text/html,<b>x</b>', false, undefined],
		['DATA:image/png;base64,iVBORw0KGgo=', true, 'DATA:image/png;base64,iVBORw0KGgo='],
		['javascript:alert(1)', true, undefined],
	] as const)('gives %j (data %s) as %j', ([source, allowData, expected]) => {
		expect(safeUrl(source, allowData)).toBe(expected)
	})
})
