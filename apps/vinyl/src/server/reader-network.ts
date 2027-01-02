import { headers } from 'next/headers'

/** The groups of an IPv6 address, and those that name the network. A provider gives a customer each address of such a network. */
const GROUPS = 8

const NETWORK_GROUPS = 4

const splitGroups = (text: string) => text.split(':').filter(Boolean)

/** The network of `address`: the first half of an IPv6 address, or an IPv4 address itself. */
export function readNetwork(address: string): string {
	if (!address.includes(':')) return address

	const [start = '', end = ''] = address.split('::')

	const first = splitGroups(start)

	const last = splitGroups(end)

	// `::` stands for the groups of zeros that the text leaves out.
	const zeros = Array.from({ length: Math.max(GROUPS - first.length - last.length, 0) }, () => '0')

	return [...first, ...zeros, ...last].slice(0, NETWORK_GROUPS).join(':')
}

/**
 * The network that the request comes from. App Platform writes the address in
 * `do-connecting-ip` and replaces one that the client sends. Without that
 * header, as on a local server, all readers are in one network.
 */
export async function readerNetwork(): Promise<string> {
	return readNetwork((await headers()).get('do-connecting-ip') ?? '')
}
