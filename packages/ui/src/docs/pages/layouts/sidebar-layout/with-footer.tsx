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

// The `footer` is last in the content column. The body grows into the free
// height of the column, so the footer sits at the bottom of a short page, and
// it scrolls with the content of a long page.
export default function WithFooter() {
	return (
		<SidebarLayout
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
