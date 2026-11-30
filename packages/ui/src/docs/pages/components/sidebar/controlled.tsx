import { ChartBar, House, Inbox, Users } from 'lucide-react'
import { useState } from 'react'
import { Sidebar, SidebarBody, SidebarItem, SidebarLabel, SidebarList } from 'ui/sidebar'

const items = [
	{ value: 'home', label: 'Home', icon: <House /> },
	{ value: 'inbox', label: 'Inbox', icon: <Inbox /> },
	{ value: 'team', label: 'Team', icon: <Users /> },
	{ value: 'reports', label: 'Reports', icon: <ChartBar /> },
]

// A sidebar is a landmark, so its name is not the name of the playground.
export default function Controlled() {
	const [value, setValue] = useState<string | null>('home')

	return (
		<div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
			<Sidebar aria-label="Pages" value={value} onValueChange={setValue}>
				<SidebarBody>
					<SidebarList aria-label="Main">
						{items.map((item) => (
							<SidebarItem key={item.value} value={item.value} icon={item.icon}>
								<SidebarLabel>{item.label}</SidebarLabel>
							</SidebarItem>
						))}
					</SidebarList>
				</SidebarBody>
			</Sidebar>
		</div>
	)
}
