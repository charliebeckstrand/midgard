import type { NavBarProps } from 'ui/nav'
import { NavBar, NavItem, NavList } from 'ui/nav'

export default function NavBarExample({ variant }: Pick<NavBarProps, 'variant'>) {
	return (
		<NavBar variant={variant} aria-label="Main">
			<NavList>
				<NavItem current>Home</NavItem>
				<NavItem>About</NavItem>
				<NavItem>Contact</NavItem>
			</NavList>
		</NavBar>
	)
}
