import { bifrost, requireGateway } from 'auth'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Badge } from 'ui/badge'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
	BreadcrumbSkeleton,
} from 'ui/breadcrumb'
import { DateTime } from 'ui/date-time'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'
import { HeadingSkeleton } from 'ui/heading'
import { Stack } from 'ui/structure/stack'
import { TextSkeleton } from 'ui/text'
import { ActivityTable } from '@/components/activity-table'
import { PageHeader } from '@/components/page-header'
import { SectionCard } from '@/components/section-card'

export const metadata: Metadata = { title: 'User' }

type Params = Promise<{ userId: string }>

/**
 * Reads the user and the activity from the gateway, and renders them.
 *
 * @internal
 */
async function UserDetails({ params }: { params: Params }) {
	const { userId } = await params

	const options = { params: { path: { id: userId } } }

	// A `400` (an id that is not a UUID) or a `404` is a user that does not
	// exist. Any other failed read throws, so an outage does not show as a
	// missing user.
	const [user, activity] = await Promise.all([
		requireGateway('/api/users/{id}', () => bifrost.GET('/api/users/{id}', options), {
			absent: [400, 404],
		}),
		requireGateway(
			'/api/users/{id}/activity',
			() => bifrost.GET('/api/users/{id}/activity', options),
			{ absent: [400, 404] },
		),
	])

	if (!user) notFound()

	return (
		<Stack gap="xl">
			<PageHeader
				title={user.email}
				breadcrumb={
					<Breadcrumb collapse>
						<BreadcrumbList>
							<BreadcrumbItem>
								<BreadcrumbLink href="/users">Users</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator />
							<BreadcrumbItem>
								<BreadcrumbLink current>{user.email}</BreadcrumbLink>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
				}
			/>

			<SectionCard title="Details">
				<DescriptionList>
					<DescriptionTerm>ID</DescriptionTerm>
					<DescriptionDetails className="font-mono">{user.id}</DescriptionDetails>
					<DescriptionTerm>Role</DescriptionTerm>
					<DescriptionDetails>{user.roles.includes('admin') ? 'Admin' : 'User'}</DescriptionDetails>
					<DescriptionTerm>Status</DescriptionTerm>
					<DescriptionDetails>
						<Badge color={user.is_active ? 'green' : 'zinc'}>
							{user.is_active ? 'Active' : 'Inactive'}
						</Badge>
					</DescriptionDetails>
					<DescriptionTerm>Email</DescriptionTerm>
					<DescriptionDetails>
						<Badge color={user.is_verified ? 'green' : 'amber'}>
							{user.is_verified ? 'Verified' : 'Not verified'}
						</Badge>
					</DescriptionDetails>
					<DescriptionTerm>Created</DescriptionTerm>
					<DescriptionDetails>
						<DateTime value={user.created_at} />
					</DescriptionDetails>
					<DescriptionTerm>Updated</DescriptionTerm>
					<DescriptionDetails>
						<DateTime value={user.updated_at} />
					</DescriptionDetails>
				</DescriptionList>
			</SectionCard>

			<SectionCard title="Recent activity">
				<ActivityTable activity={activity?.data ?? []} />
			</SectionCard>
		</Stack>
	)
}

/**
 * The header and the cards while the user loads. The skeletons are
 * `aria-hidden`, so the region is `aria-busy` (CONVENTIONS §3.7).
 *
 * @internal
 */
function UserDetailsLoading() {
	return (
		<Stack gap="xl" aria-busy="true">
			<Stack gap="xl">
				<HeadingSkeleton />
				<BreadcrumbSkeleton crumbs={2} />
			</Stack>
			<SectionCard title="Details">
				<TextSkeleton />
			</SectionCard>
			<SectionCard title="Recent activity">
				<TextSkeleton />
			</SectionCard>
		</Stack>
	)
}

/**
 * One user: the details of the account, and its recent activity.
 *
 * @remarks
 * The id comes from the address, and the title is the email of the user, so
 * the whole page waits in one boundary. Its loading state keeps the shape of
 * the page, and a navigation to the page shows it at once. An id that names no
 * user gives the not-found page.
 */
export default function UserDetailsPage({ params }: { params: Params }) {
	return (
		<Suspense fallback={<UserDetailsLoading />}>
			<UserDetails params={params} />
		</Suspense>
	)
}
