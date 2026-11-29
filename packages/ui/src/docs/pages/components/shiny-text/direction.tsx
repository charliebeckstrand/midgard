import { ShinyText } from 'ui/shiny-text'
import { Stack } from 'ui/structure/stack'

export default function Direction() {
	return (
		<Stack gap="sm" align="start">
			<ShinyText className="text-3xl font-semibold">Toward the start</ShinyText>
			<ShinyText direction="end" className="text-3xl font-semibold">
				Toward the end
			</ShinyText>
		</Stack>
	)
}
