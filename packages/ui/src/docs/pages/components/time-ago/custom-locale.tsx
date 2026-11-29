import { Code } from 'ui/code'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { TimeAgo } from 'ui/time-ago'
import { MINUTE, useNow } from './use-now.ts'

const locales = ['fr-FR', 'it-IT', 'en-US']

export default function CustomLocale() {
	const now = useNow()

	return (
		<Stack gap="xs">
			{locales.map((locale) => (
				<Flex key={locale} gap="sm" align="center">
					<Code>{locale}</Code>
					<TimeAgo value={now - 5 * MINUTE} locale={locale} lang={locale} />
				</Flex>
			))}
		</Stack>
	)
}
