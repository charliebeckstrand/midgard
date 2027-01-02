import { expect, it, vi } from 'vitest'
import { readNetwork } from '../../server/reader-network'

vi.mock('next/headers', () => ({}))

it.each([
	['203.0.113.9', '203.0.113.9'],
	['2001:db8:1:2:3:4:5:6', '2001:db8:1:2'],
	['2001:db8:1:2::6', '2001:db8:1:2'],
	['2001:db8::3:4:5:6', '2001:db8:0:0'],
	['2001:db8::1', '2001:db8:0:0'],
	['::1', '0:0:0:0'],
	['', ''],
])('takes the address %j as the network %j', (address, network) => {
	expect(readNetwork(address)).toBe(network)
})
