/** The tabs of the account page. */
export type AccountTab = 'profile' | 'security'

/**
 * The address of a tab of the account page. The profile tab has the plain
 * address, because the page opens on it.
 */
export function accountTabPath(tab: AccountTab): string {
	return tab === 'security' ? '/account?tab=security' : '/account'
}

/**
 * The tab that the search params name. A refused connect comes back with only
 * `?error=`, and its message is on the security tab.
 */
export function accountTab({ tab, error }: { tab?: unknown; error?: unknown }): AccountTab {
	return tab === 'security' || error !== undefined ? 'security' : 'profile'
}
