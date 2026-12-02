// @vitest-environment node
import { prerender } from 'react-dom/static'
import { describe, expect, it } from 'vitest'
import { useIsRtl } from '../../hooks/use-is-rtl'
import { defineMessage, useIntl } from '../../primitives/intl'
import { LocaleProvider } from '../../providers/locale'

const greeting = defineMessage({
	id: 'test.greeting',
	defaultMessage: 'Hello',
	description: 'The greeting of a test app.',
})

function Greeting() {
	return <p>{useIntl().formatMessage(greeting)}</p>
}

function DirectionReader() {
	return <output>{useIsRtl() ? 'reads rtl' : 'reads ltr'}</output>
}

/** The text of a stream of HTML. */
async function readStream(stream: ReadableStream<Uint8Array>): Promise<string> {
	return new Response(stream).text()
}

describe('LocaleProvider on the server', () => {
	it('waits for the translation of the locale, so the markup has no English text', async () => {
		const catalogs = { es: async () => ({ default: { 'test.greeting': 'Hola' } }) }

		const { prelude } = await prerender(
			<LocaleProvider locale="es-ES" catalogs={catalogs}>
				<Greeting />
			</LocaleProvider>,
		)

		const html = await readStream(prelude)

		expect(html).toContain('Hola')

		expect(html).not.toContain('Hello')
	})

	it('writes the direction of the locale, which the server render reads', async () => {
		const { prelude } = await prerender(
			<LocaleProvider locale="ar-EG">
				<DirectionReader />
			</LocaleProvider>,
		)

		const html = await readStream(prelude)

		expect(html).toContain('dir="rtl"')

		expect(html).toContain('reads rtl')
	})

	it('gives a nested locale of the other direction its own scope', async () => {
		const { prelude } = await prerender(
			<LocaleProvider locale="he">
				<LocaleProvider locale="en-US">
					<DirectionReader />
				</LocaleProvider>
			</LocaleProvider>,
		)

		expect(await readStream(prelude)).toContain('reads ltr')
	})

	it('keeps the direction of the enclosing region with no locale of its own', async () => {
		const { prelude } = await prerender(
			<LocaleProvider locale="fa-IR">
				<LocaleProvider currency="EUR">
					<DirectionReader />
				</LocaleProvider>
			</LocaleProvider>,
		)

		expect(await readStream(prelude)).toContain('reads rtl')
	})
})
