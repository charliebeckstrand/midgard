import { Activity, Inbox, Pencil, Settings, Trash, Users } from 'lucide-react'
import { useState } from 'react'
import { foldText } from 'ui/core'
import { Heading } from 'ui/heading'
import { IconButton } from 'ui/icon-button'
import { SidebarLayout, SidebarLayoutBody, SidebarLayoutHeader } from 'ui/layouts'
import {
	FormFilters,
	FormFiltersBar,
	FormFiltersClear,
	FormFiltersField,
	FormFiltersRow,
} from 'ui/modules/form'
import { useIntl } from 'ui/primitives/intl'
import { DensityProvider, type DensityProviderProps } from 'ui/providers/density'
import { SearchInput } from 'ui/search-input'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import {
	Sidebar,
	SidebarBody,
	SidebarHeader,
	SidebarItem,
	SidebarLabel,
	SidebarSection,
} from 'ui/sidebar'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'ui/table'
import { Text } from 'ui/text'
import { type OrderStatus, orderStatuses, orders } from '../../../data/commerce.ts'
import { ResetButton } from '../../../kit/reset-button.tsx'

const navItems = [
	{ icon: <Inbox />, label: 'Inbox', current: true },
	{ icon: <Users />, label: 'Customers' },
	{ icon: <Activity />, label: 'Activity' },
	{ icon: <Settings />, label: 'Settings' },
]

type OrderFilters = {
	id: string | undefined
	status: OrderStatus | undefined
}

function FiltersReset() {
	return (
		<FormFiltersClear>
			<ResetButton type="button" />
		</FormFiltersClear>
	)
}

function OrdersFilters({
	value,
	onValueChange,
}: {
	value: OrderFilters
	onValueChange: (value: OrderFilters) => void
}) {
	return (
		<FormFilters aria-label="Order filters" value={value} onValueChange={onValueChange}>
			<FormFiltersBar>
				<FormFiltersRow>
					<FormFiltersField name="id">
						<SearchInput
							aria-label="Order ID"
							placeholder="Search by order ID"
							autoComplete="off"
						/>
					</FormFiltersField>
					<FormFiltersField name="status">
						<Select
							aria-label="Status"
							placeholder="All statuses"
							displayValue={(value: OrderStatus) => orderStatuses[value]}
						>
							{(['completed', 'processing', 'pending'] as const).map((status) => (
								<SelectOption key={status} value={status}>
									<SelectLabel>{orderStatuses[status]}</SelectLabel>
								</SelectOption>
							))}
						</Select>
					</FormFiltersField>
				</FormFiltersRow>
				<FiltersReset />
			</FormFiltersBar>
		</FormFilters>
	)
}

// The sidebar of the preview is a second navigation landmark on the page, so
// it takes a name of its own.
const sidebar = (
	<Sidebar aria-label="Acme Inc.">
		<SidebarHeader>
			<Heading level={3}>Acme Inc.</Heading>
		</SidebarHeader>
		<SidebarBody>
			<SidebarSection>
				{navItems.map((item) => (
					<SidebarItem key={item.label} icon={item.icon} current={item.current}>
						<SidebarLabel>{item.label}</SidebarLabel>
					</SidebarItem>
				))}
			</SidebarSection>
		</SidebarBody>
	</Sidebar>
)

export default function DensityPlayground(props: DensityProviderProps) {
	const intl = useIntl()

	const [filters, setFilters] = useState<OrderFilters>({ id: undefined, status: undefined })

	const filteredOrders = orders.filter(
		(order) =>
			(!filters.id || foldText(order.id).includes(foldText(filters.id))) &&
			(!filters.status || order.status === filters.status),
	)

	return (
		<DensityProvider {...props}>
			<SidebarLayout sidebar={sidebar}>
				<SidebarLayoutHeader>
					<Heading level={2}>Orders</Heading>
				</SidebarLayoutHeader>
				<SidebarLayoutBody>
					<Stack gap="md">
						<OrdersFilters value={filters} onValueChange={setFilters} />
						{filteredOrders.length ? (
							<Table>
								<TableHead>
									<TableRow>
										<TableHeader>Order</TableHeader>
										<TableHeader>Customer</TableHeader>
										<TableHeader>Status</TableHeader>
										<TableHeader className="text-end">Amount</TableHeader>
										<TableHeader className="text-end">Actions</TableHeader>
									</TableRow>
								</TableHead>
								<TableBody>
									{filteredOrders.map((order) => (
										<TableRow key={order.id}>
											<TableCell className="font-medium whitespace-nowrap">{order.id}</TableCell>
											<TableCell>{order.customer}</TableCell>
											<TableCell>{orderStatuses[order.status]}</TableCell>
											<TableCell className="text-end">
												{intl.formatNumber(order.amount, { style: 'currency', currency: 'USD' })}
											</TableCell>
											<TableCell>
												<Flex justify="end">
													<IconButton
														aria-label={`Edit order ${order.id}`}
														color="blue"
														icon={<Pencil />}
													/>
													<IconButton
														aria-label={`Delete order ${order.id}`}
														color="red"
														icon={<Trash />}
													/>
												</Flex>
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						) : (
							<Text tone="warning">No orders match your filters.</Text>
						)}
					</Stack>
				</SidebarLayoutBody>
			</SidebarLayout>
		</DensityProvider>
	)
}
