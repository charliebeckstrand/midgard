import { Flex } from 'ui/structure/flex'
import type { VinylDiscProps } from './vinyl-disc'
import { VinylDisc } from './vinyl-disc'

/**
 * A small disc before a line of text. It starts with an empty text, so its
 * baseline is that of the line and not the bottom of the disc.
 */
export function TextDisc({ format }: Pick<VinylDiscProps, 'format'>) {
	return (
		<Flex as="span" align="center" className="shrink-0 before:content-['\200b']">
			<VinylDisc format={format} className="size-5" />
		</Flex>
	)
}
