import { PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { LowStockPanel, RecentOrdersPanel } from '../components/ActivityPanels'
import { KpiSection } from '../components/KpiTiles'
import { SalesPanel, TopProductsPanel } from '../components/SalesPanel'
import { useSales } from '../useSales'

export default function DashboardPage() {
  useDocumentTitle('Dashboard')
  const sales = useSales()
  return (
    <>
      <PageHeader title="Dashboard" description="How the shop is doing: sales, orders waiting for you and stock that needs attention." />
      <div className="space-y-6">
        <KpiSection />
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <SalesPanel sales={sales} />
          <TopProductsPanel sales={sales} />
        </div>
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <RecentOrdersPanel />
          <LowStockPanel />
        </div>
      </div>
    </>
  )
}
