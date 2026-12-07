import { Inbox, Settings, Users } from 'lucide-react'
import { Heading } from 'ui/heading'
import { SidebarLayout } from 'ui/layouts'
import { Sidebar, SidebarBody, SidebarItem, SidebarLabel, SidebarSection } from 'ui/sidebar'
import { Text } from 'ui/text'

const navItems = [
	{ id: 'inbox', icon: <Inbox />, label: 'Inbox', current: true },
	{ id: 'team', icon: <Users />, label: 'Team' },
	{ id: 'settings', icon: <Settings />, label: 'Settings' },
]

// `layout="drawer"` keeps the sidebar in a drawer at each width. The navbar
// holds the menu button and `navbar`, and it stays above the content, which
// scrolls below it. The body grows into the free height of the content, so the
// `footer` sits at the bottom of the short page.
export default function DrawerAtEachWidth() {
	return (
		<SidebarLayout
			layout="drawer"
			navbar={<Text className="font-medium">Harbor Labs</Text>}
			sidebar={
				<Sidebar aria-label="Harbor Labs">
					<SidebarBody>
						<SidebarSection>
							{navItems.map((item) => (
								<SidebarItem key={item.id} icon={item.icon} current={item.current}>
									<SidebarLabel>{item.label}</SidebarLabel>
								</SidebarItem>
							))}
						</SidebarSection>
					</SidebarBody>
				</Sidebar>
			}
			header={<Heading level={2}>Inbox</Heading>}
			footer={<Text>Synced a minute ago</Text>}
		>
			<Text>You have no new messages.</Text>
		</SidebarLayout>
	)
}
