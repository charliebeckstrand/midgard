import { NavBar, NavItem, NavList } from 'ui/nav'

export default function NavBarExample() {
	return (
		<NavBar aria-label="Main">
			<NavList>
				<NavItem current>Home</NavItem>
				<NavItem>About</NavItem>
				<NavItem>Contact</NavItem>
			</NavList>
		</NavBar>
	)
}
