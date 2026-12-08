import type { SwatchProps } from 'ui/swatch'
import { Swatch } from 'ui/swatch'

export default function SwatchPlayground(props: SwatchProps) {
	return <Swatch color="blue" label="Blue" {...props} />
}
