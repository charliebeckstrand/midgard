import { Folder, House, Inbox, LogOut, MessageCircle, Plus, Settings } from 'lucide-react'
import { Heading } from 'ui/heading'
import { IconButton } from 'ui/icon-button'
import {
	Sidebar,
	SidebarBody,
	SidebarDivider,
	SidebarHeader,
	SidebarItem,
	SidebarLabel,
	SidebarList,
	SidebarSection,
} from 'ui/sidebar'
import { Flex } from 'ui/structure/flex'
import { Spacer } from 'ui/structure/spacer'
import { Text } from 'ui/text'

const main = [
	{ value: 'home', label: 'Home', icon: <House /> },
	{ value: 'inbox', label: 'Inbox', icon: <Inbox /> },
]

const projects = [
	{ value: 'midgard', label: 'Midgard' },
	{ value: 'asgard', label: 'Asgard' },
]

const chats = [
	{ value: 'general', label: 'General' },
	{ value: 'design', label: 'Design' },
]

export default function Sections() {
	return (
		<Sidebar aria-label="Workspace" defaultValue="home">
			<SidebarHeader>
				<Heading level={3}>Workspace</Heading>
			</SidebarHeader>
			<SidebarBody>
				<SidebarList aria-label="Main">
					{main.map((item) => (
						<SidebarItem key={item.value} icon={item.icon} value={item.value}>
							<SidebarLabel>{item.label}</SidebarLabel>
						</SidebarItem>
					))}
				</SidebarList>

				<SidebarDivider />

				<SidebarSection>
					<Flex align="center" justify="between" gap="sm">
						<Text tone="muted" size="xs" className="uppercase tracking-wide">
							Projects
						</Text>
						<IconButton
							variant="plain"
							size="sm"
							aria-label="New project"
							icon={<Plus />}
							tooltip
						/>
					</Flex>
					<SidebarList aria-label="Projects">
						{projects.map((project) => (
							<SidebarItem key={project.value} icon={<Folder />} value={project.value}>
								<SidebarLabel>{project.label}</SidebarLabel>
							</SidebarItem>
						))}
					</SidebarList>
				</SidebarSection>

				<SidebarSection>
					<Flex align="center" justify="between" gap="sm">
						<Text tone="muted" size="xs" className="uppercase tracking-wide">
							Chats
						</Text>
						<IconButton variant="plain" size="sm" aria-label="New chat" icon={<Plus />} tooltip />
					</Flex>
					<SidebarList aria-label="Chats">
						{chats.map((chat) => (
							<SidebarItem key={chat.value} icon={<MessageCircle />} value={chat.value}>
								<SidebarLabel>{chat.label}</SidebarLabel>
							</SidebarItem>
						))}
					</SidebarList>
				</SidebarSection>

				<Spacer />

				<SidebarSection>
					<Text tone="muted" size="xs" className="py-2 uppercase tracking-wide">
						Wade Cooper
					</Text>
					<SidebarList aria-label="Account">
						<SidebarItem icon={<Settings />}>
							<SidebarLabel>Settings</SidebarLabel>
						</SidebarItem>
						<SidebarItem icon={<LogOut />}>
							<SidebarLabel>Sign out</SidebarLabel>
						</SidebarItem>
					</SidebarList>
				</SidebarSection>
			</SidebarBody>
		</Sidebar>
	)
}
