import type { TabContentsProps, TabsProps } from 'ui/tabs'
import { Tab, TabContent, TabContents, TabList, Tabs } from 'ui/tabs'
import { Text } from 'ui/text'
import { settings } from './settings.ts'

type TabsPlaygroundProps = TabsProps & Pick<TabContentsProps, 'animate'>

export default function TabsPlayground({ animate, ...props }: TabsPlaygroundProps) {
	return (
		<Tabs defaultValue="account" {...props}>
			<TabList aria-label="Settings">
				{settings.map((section) => (
					<Tab key={section.id} value={section.id}>
						{section.label}
					</Tab>
				))}
			</TabList>
			<TabContents animate={animate}>
				{settings.map((section) => (
					<TabContent key={section.id} value={section.id}>
						<Text tone="muted">{section.text}</Text>
					</TabContent>
				))}
			</TabContents>
		</Tabs>
	)
}
