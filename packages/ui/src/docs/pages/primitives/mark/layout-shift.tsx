import { Nav, NavItem, NavList } from 'ui/nav'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { regions } from '../../../data/commerce.ts'

const items = Object.entries(regions).map(([value, label]) => ({ value, label }))

// The notice over the list moves each item down. The mark moves with its item
// and does not travel, because the current item did not change.
export default function LayoutShift({ notice }: { notice: boolean }) {
	return (
		<Stack gap="sm" className="max-w-56">
			{notice && <Text tone="muted">Prices in the West region change on June 18.</Text>}
			<Nav aria-label="Region" defaultValue="north">
				<NavList>
					{items.map(({ value, label }) => (
						<NavItem key={value} value={value}>
							{label}
						</NavItem>
					))}
				</NavList>
			</Nav>
		</Stack>
	)
}
