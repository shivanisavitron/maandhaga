import { PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { ColorsPanel } from '../components/ColorsPanel'
import { SizesPanel } from '../components/SizesPanel'

export default function SizesColorsPage() {
  useDocumentTitle('Sizes & colours')
  return (
    <>
      <PageHeader title="Sizes & colours" description="The sizes and colours that product variants are made from." />
      <div className="grid gap-8 xl:grid-cols-2">
        <SizesPanel />
        <ColorsPanel />
      </div>
    </>
  )
}
