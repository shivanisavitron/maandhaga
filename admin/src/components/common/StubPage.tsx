import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { Card, EmptyState, PageHeader } from './ui'

/** Honest placeholder for a screen that a later task builds. No controls, no fake data. */
export function StubPage({ title, description }: { title: string; description: string }) {
  useDocumentTitle(title)
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card>
        <EmptyState title="This section is being built" message="The screen for this area is not available yet. The rest of the console is fully usable." />
      </Card>
    </>
  )
}
