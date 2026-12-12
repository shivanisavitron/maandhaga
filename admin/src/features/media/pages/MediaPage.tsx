import { MediaLibrary } from '../components/MediaLibrary'
import { Card, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'

export default function MediaPage() {
  useDocumentTitle('Media library')
  return (
    <>
      <PageHeader title="Media library" description="Images available to products, categories, banners and collections." />
      <Card className="p-4 sm:p-5">
        <MediaLibrary mode="manage" />
      </Card>
    </>
  )
}
