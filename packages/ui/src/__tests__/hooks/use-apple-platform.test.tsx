// @vitest-environment node

import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { useApplePlatform } from '../../hooks/use-apple-platform'

function Platform() {
	return <span>{String(useApplePlatform())}</span>
}

describe('useApplePlatform', () => {
	// The server does not know the platform of the reader.
	it('renders as on Apple on the server', () => {
		expect(renderToString(<Platform />)).toBe('<span>true</span>')
	})
})
