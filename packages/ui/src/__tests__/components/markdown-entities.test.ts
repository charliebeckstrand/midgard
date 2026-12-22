// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { decodeEntities } from '../../components/markdown/markdown-entities'

describe('decodeEntities', () => {
	it.each([
		['&#65;', 'A'],
		['&#x41;', 'A'],
		['&#X41;', 'A'],
		['&#0;', '\uFFFD'],
		['&#55296;', '\uFFFD'],
		['&#xDFFF;', '\uFFFD'],
		['&#x110000;', '\uFFFD'],
	])('decodes %s', (reference, character) => {
		expect(decodeEntities(reference)).toBe(character)
	})

	it('reads the case of a name', () => {
		expect(decodeEntities('&amp; &AMP; &Copy;')).toBe('& &AMP; &Copy;')
	})
})
