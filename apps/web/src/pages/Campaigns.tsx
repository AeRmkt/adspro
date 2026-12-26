import { PageHeader } from '../components/PageHeader'
import { DashboardFilters } from '../components/DashboardFilters'
import { CampaignsTable } from '../components/CampaignsTable'

export default function Campaigns() {
  return (
    <div className="page">
      <PageHeader title="Campanhas" description="Todas as métricas, campanha por campanha">
        <DashboardFilters />
      </PageHeader>
      <CampaignsTable />
    </div>
  )
}
