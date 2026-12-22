import type { AspectRatioProps } from 'ui/aspect-ratio'
import { AspectRatio } from 'ui/aspect-ratio'
import { Card } from 'ui/card'
import { Code } from 'ui/code'

export default function AspectRatioPlayground({ ratio = '1/1' }: Pick<AspectRatioProps, 'ratio'>) {
	return (
		<Card className="p-0">
			<AspectRatio ratio={ratio} className="flex items-center justify-center">
				<Code>{ratio}</Code>
			</AspectRatio>
		</Card>
	)
}
