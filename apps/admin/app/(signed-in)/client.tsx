'use client'

import type { User } from 'auth'
import { ChevronsUpDown, KeyRound, LogOut, Settings2, Shield, Users } from 'lucide-react'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { use } from 'react'
import { SignOutMenuItem, signOut } from 'shared/auth'
import { Avatar } from 'ui/avatar'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { SidebarLayout, StackedLayout } from 'ui/layouts'
import { Link } from 'ui/link'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from 'ui/menu'
import { NavBar } from 'ui/nav'
import { OffcanvasContext, useOffcanvasClose } from 'ui/primitives/offcanvas'
import { AppearanceSettings, AppearanceSidebarField } from 'ui/providers/appearance'
import { UIProvider } from 'ui/providers/ui'
import {
	Sidebar,
	SidebarBody,
	SidebarFooter,
	SidebarHeader,
	SidebarItem,
	SidebarLabel,
	SidebarSection,
} from 'ui/sidebar'
import { Container } from 'ui/structure/container'
import { Flex } from 'ui/structure/flex'
import { Spacer } from 'ui/structure/spacer'
import { Text } from 'ui/text'

type SignedInClientProps = {
	user: User
	/**
	 * Whether the user is an admin. An admin gets the sidebar, and each other
	 * user gets the header.
	 */
	admin: boolean
	children: ReactNode
}

/**
 * Chrome of each signed-in page. An admin gets the sidebar with the admin
 * pages. Each other user gets a header, because that user can open only the
 * account page.
 *
 * @remarks
 * The layout of the group renders it, so the chrome stays mounted when the
 * admin goes between the admin pages and the account page.
 */
export function SignedInClient({ user, admin, children }: SignedInClientProps) {
	if (!admin) return <HeaderShell user={user}>{children}</HeaderShell>

	return <SidebarShell user={user}>{children}</SidebarShell>
}

/**
 * The tabs of the settings of an admin after the "UI" tab: a "Sidebar" tab
 * with the variant of the inline sidebar.
 */
const settingsTabs = [{ label: 'Sidebar', children: <AppearanceSidebarField label="Variant" /> }]

/**
 * Whether this copy of the sidebar is in the drawer of the phone layout. An
 * offcanvas that is not over an inline layout surrounds that copy.
 */
function useInDrawer(): boolean {
	const offcanvas = use(OffcanvasContext)

	return offcanvas !== null && !offcanvas.inline
}

/**
 * The settings of an admin, as an item in the footer of the sidebar. The
 * variant applies only to the inline sidebar. Thus the copy of the sidebar in
 * the drawer has no "Sidebar" tab.
 */
function SidebarSettings() {
	const inDrawer = useInDrawer()

	return (
		<AppearanceSettings
			tabs={inDrawer ? undefined : settingsTabs}
			// The item opens the dialog over the drawer, so it does not close the drawer.
			trigger={
				<SidebarItem icon={<Settings2 />} closeOnClick={false}>
					<SidebarLabel>Settings</SidebarLabel>
				</SidebarItem>
			}
		/>
	)
}

/**
 * The account of an admin in the footer of the sidebar. The inline sidebar has
 * one item that opens the account menu. The drawer has room for the items of
 * that menu, so it shows them as sidebar items under the email.
 */
function SidebarAccount({ user }: { user: User }) {
	const pathname = usePathname()

	const inDrawer = useInDrawer()

	if (inDrawer) {
		return (
			<SidebarSection className="density-pt-[2,3,4,5,6]">
				{/* The inline padding is the padding of an item, so the email lines up with the icons. */}
				<Text tone="muted" className="truncate density-px-[1,1.5,2,2.5,3]">
					{user.email}
				</Text>
				<SidebarItem href="/account" match="prefix" icon={<KeyRound />}>
					<SidebarLabel>Account</SidebarLabel>
				</SidebarItem>
				<SidebarItem icon={<LogOut />} onClick={signOut}>
					<SidebarLabel>Sign out</SidebarLabel>
				</SidebarItem>
			</SidebarSection>
		)
	}

	return (
		<UserMenu placement="top-start">
			<SidebarItem current={pathname.startsWith('/account')} closeOnClick={false}>
				<UserAvatar user={user} />
				<SidebarLabel>{user.email}</SidebarLabel>
				<Icon icon={<ChevronsUpDown />} />
			</SidebarItem>
		</UserMenu>
	)
}

/**
 * Sidebar chrome of an admin: the navigation, the account menu, and the
 * appearance settings.
 *
 * @internal
 * @remarks Gives the current pathname to `UIProvider`, so each item with an
 * `href` marks itself current. In the inline sidebar, the account item is a menu
 * trigger, not a link, so it sets `current` itself. The chrome renders at request time, after the
 * session, so `usePathname` here does not stop the prerender of a route with
 * params.
 *
 * The page scrolls (`SidebarLayout`). On a navigation to a new page, the
 * router scrolls the new page into view, so the page starts at the top.
 */
function SidebarShell({ user, children }: { user: User; children: ReactNode }) {
	const pathname = usePathname()

	return (
		<UIProvider pathname={pathname}>
			<SidebarLayout
				navbar={
					// The inline padding is the padding of the layout, so the menu button
					// has the same gap on each side.
					<NavBar variant="plain" className="density-px-[2,4,6,8,10] py-0">
						<AppName current={pathname === '/'} />
					</NavBar>
				}
				sidebar={
					<Sidebar>
						<SidebarHeader>
							<AppName current={pathname === '/'} />
						</SidebarHeader>
						<SidebarBody>
							<SidebarSection>
								<SidebarItem href="/users" match="prefix" icon={<Users />}>
									<SidebarLabel>Users</SidebarLabel>
								</SidebarItem>
								<SidebarItem href="/security" match="prefix" icon={<Shield />}>
									<SidebarLabel>Security</SidebarLabel>
								</SidebarItem>
							</SidebarSection>
						</SidebarBody>
						<SidebarFooter>
							<SidebarSettings />
							<SidebarAccount user={user} />
						</SidebarFooter>
					</Sidebar>
				}
			>
				{/* The body of the page, in the main landmark of the layout. */}
				{children}
			</SidebarLayout>
		</UIProvider>
	)
}

/**
 * Header chrome of a user that is not an admin: the name of the app, the
 * appearance settings, and the account menu. The layout is at least as tall as
 * the viewport, and the page scrolls (see `StackedLayout`).
 *
 * @internal
 */
function HeaderShell({ user, children }: { user: User; children: ReactNode }) {
	return (
		<StackedLayout
			className="min-h-dvh w-full"
			header={
				<div className="border-b border-zinc-950/5 dark:border-white/5">
					<Container width="md" padding="md">
						<Flex align="center" gap="sm" className="py-2.5">
							<Link href="/account" className="flex">
								<Brand />
							</Link>
							<Spacer />
							<AppearanceSettings />
							<UserMenu placement="bottom-end">
								<Button variant="plain" aria-label="User menu">
									<UserAvatar user={user} />
								</Button>
							</UserMenu>
						</Flex>
					</Container>
				</div>
			}
		>
			<Container width="md" padding="md" className="density-pt-[2,3,4,5,6] pb-8 lg:pb-12">
				{children}
			</Container>
		</StackedLayout>
	)
}

/**
 * The name of the app at the top of the sidebar and in the mobile navbar, a
 * link to the dashboard. The name has the size of a heading. It is solid on
 * the dashboard and muted on each other page.
 *
 * @internal
 * @remarks The link is not a `SidebarItem`, so it closes the drawer itself,
 * with the rule of an item. Outside the drawer, the close does nothing.
 */
function AppName({ current }: { current: boolean }) {
	const closeOffcanvas = useOffcanvasClose()

	return (
		<Link
			href="/"
			aria-current={current ? 'page' : undefined}
			className="flex"
			onClick={closeOffcanvas}
		>
			<Text as="span" tone={current ? 'default' : 'muted'} className="font-black text-lg">
				Admin
			</Text>
		</Link>
	)
}

/** The mark and the name of the app. @internal */
function Brand() {
	return (
		<Flex as="span" align="center" gap="sm">
			<Image src="/gradient.png" alt="" width={24} height={24} />
			<Text className="font-black text-lg">Admin</Text>
		</Flex>
	)
}

/** Avatar of the user, with the first letter of the email. @internal */
function UserAvatar({ user }: { user: User }) {
	return (
		<Avatar
			initials={user.email[0]?.toUpperCase() ?? 'U'}
			// The avatar does not shrink beside a long email, so it stays a circle.
			className="shrink-0 bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
		/>
	)
}

type UserMenuProps = {
	placement: 'top-start' | 'bottom-end'
	/** The trigger. */
	children: ReactNode
}

/**
 * User menu: the account link, and sign-out.
 *
 * @internal
 * @remarks Sign-out is `SignOutMenuItem` from `shared/auth`. The account link
 * is not a `SidebarItem`, so it closes the drawer itself, with the rule of an
 * item. The close is for the sheet of a wide page that hides its sidebar,
 * because the drawer of a phone has no menu ({@link SidebarAccount}). Outside a
 * panel, the close does nothing.
 */
function UserMenu({ placement, children }: UserMenuProps) {
	const closeOffcanvas = useOffcanvasClose()

	return (
		<Menu placement={placement}>
			<MenuTrigger>{children}</MenuTrigger>
			<MenuContent>
				<MenuItem href="/account" onClick={closeOffcanvas}>
					<Icon icon={<KeyRound />} />
					<MenuLabel>Account</MenuLabel>
				</MenuItem>
				<MenuSeparator />
				<SignOutMenuItem />
			</MenuContent>
		</Menu>
	)
}
