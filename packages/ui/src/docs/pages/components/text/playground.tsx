import type { TextProps } from 'ui/text'
import { Text } from 'ui/text'

export default function TextPlayground(props: TextProps) {
	return <Text {...props}>Invoices go out on the first business day of each month.</Text>
}
