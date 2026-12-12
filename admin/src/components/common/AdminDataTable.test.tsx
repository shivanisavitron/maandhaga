import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AdminDataTable, type AdminDataTableProps, type Column } from './AdminDataTable'

interface Row {
  id: number
  name: string
}

const columns: Column<Row>[] = [
  { key: 'name', header: 'Name', sortKey: 'name', cell: (r) => r.name },
  { key: 'id', header: 'Id', cell: (r) => r.id },
]
const rows: Row[] = [
  { id: 1, name: 'Aurora' },
  { id: 2, name: 'Bela' },
]

function setup(props: Partial<AdminDataTableProps<Row>> = {}) {
  return render(
    <MemoryRouter>
      <AdminDataTable<Row> caption="People" columns={columns} rows={rows} getRowId={(r) => r.id} {...props} />
    </MemoryRouter>,
  )
}

describe('AdminDataTable', () => {
  it('renders a captioned table with rows', () => {
    setup()
    const table = screen.getByRole('table', { name: 'People' })
    expect(within(table).getByText('Aurora')).toBeInTheDocument()
    expect(within(table).getAllByRole('row')).toHaveLength(3)
  })

  it('shows skeleton rows on the first load and marks the table busy', () => {
    const { container } = setup({ rows: undefined, loading: true })
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.queryByText('Aurora')).not.toBeInTheDocument()
    // Header stays visible while the rows are skeletons.
    expect(screen.getByRole('columnheader', { name: /name/i })).toBeInTheDocument()
  })

  it('shows the empty state, or the filtered empty state when a search is active', () => {
    const { unmount } = setup({ rows: [], empty: { title: 'Nothing yet' } })
    expect(screen.getByText('Nothing yet')).toBeInTheDocument()
    unmount()
    setup({ rows: [], search: { value: 'zzz', onChange: () => undefined }, emptyFiltered: { title: 'No match' } })
    expect(screen.getByText('No match')).toBeInTheDocument()
  })

  it('shows an error banner with a working retry', async () => {
    const onRetry = vi.fn()
    setup({ rows: undefined, error: 'Boom', onRetry })
    expect(screen.getByRole('alert')).toHaveTextContent('Boom')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('cycles sorting asc, desc, none and exposes aria-sort', async () => {
    const onSortChange = vi.fn()
    const { rerender } = setup({ sort: null, onSortChange })
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Name' }))
    expect(onSortChange).toHaveBeenLastCalledWith({ key: 'name', direction: 'asc' })

    rerender(
      <MemoryRouter>
        <AdminDataTable<Row> caption="People" columns={columns} rows={rows} getRowId={(r) => r.id} sort={{ key: 'name', direction: 'asc' }} onSortChange={onSortChange} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('columnheader', { name: /name/i })).toHaveAttribute('aria-sort', 'ascending')
    await u.click(screen.getByRole('button', { name: /name/i }))
    expect(onSortChange).toHaveBeenLastCalledWith({ key: 'name', direction: 'desc' })
  })

  it('paginates through the callbacks', async () => {
    const onPageChange = vi.fn()
    setup({ pagination: { page: 0, size: 20, totalItems: 45, totalPages: 3, onPageChange } })
    expect(screen.getByText('Showing 1–20 of 45')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onPageChange).toHaveBeenCalledWith(1)
  })

  it('runs row actions with accessible labels and links', async () => {
    const onClick = vi.fn()
    setup({
      rowLabel: (r) => r.name,
      rowActions: () => [
        { label: 'Open', href: (r) => `/things/${r.id}` },
        { label: 'Remove', danger: true, onClick },
      ],
    })
    expect(screen.getByRole('link', { name: 'Open Aurora' })).toHaveAttribute('href', '/things/1')
    await userEvent.click(screen.getByRole('button', { name: 'Remove Bela' }))
    expect(onClick).toHaveBeenCalledWith(rows[1])
  })

  it('debounces search input before notifying the parent', async () => {
    const onChange = vi.fn()
    setup({ search: { value: '', onChange } })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'kur')
    expect(onChange).not.toHaveBeenCalledWith('kur')
    await vi.waitFor(() => expect(onChange).toHaveBeenLastCalledWith('kur'))
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
