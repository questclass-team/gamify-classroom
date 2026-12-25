import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { Dialog } from '../../components/blask/Dialog'
import { Table } from '../../components/blask/Table'
import { bulkRoleReportTitle, type BulkRoleOutcome, type BulkRoleReport } from './accounts'

const OUTCOME_LABEL: Record<BulkRoleOutcome, string> = {
  changed: 'Zmieniono',
  already: 'Bez zmian',
  skipped: 'Pominięto',
  failed: 'Błąd',
}

const OUTCOME_CHIP: Record<BulkRoleOutcome, string> = {
  changed: 'blask-chip-done',
  already: 'blask-chip-line',
  skipped: 'blask-chip-line',
  failed: 'blask-chip-overdue',
}

/** What a bulk role change did to every selected account: changed, already had it, skipped, failed. */
export function BulkRoleReportDialog({
  open,
  report,
  onClose,
}: {
  open: boolean
  report: BulkRoleReport
  onClose: () => void
}) {
  const { changed, already, skipped, failed } = report.counts
  const tone = failed === 0 ? (changed > 0 ? 'success' : 'info') : changed > 0 ? 'partial' : 'error'
  return (
    <Dialog
      wide
      open={open}
      onClose={onClose}
      title="Raport zmiany ról"
      footer={
        <Button variant="primary" data-autofocus onClick={onClose}>
          Zamknij
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <BlaskNotice tone={tone} title={bulkRoleReportTitle(report)}>
          <p className="text-sm">
            Zmieniono: <span className="blask-num">{changed}</span> · już miało tę rolę:{' '}
            <span className="blask-num">{already}</span> · pominięto:{' '}
            <span className="blask-num">{skipped}</span> · błędy:{' '}
            <span className="blask-num">{failed}</span>
          </p>
        </BlaskNotice>
        <div className="blask-panel overflow-hidden">
          <Table caption="Wynik dla każdego konta">
            <thead>
              <tr>
                <th scope="col">Konto</th>
                <th scope="col">Wynik</th>
                <th scope="col">Szczegóły</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row) => (
                <tr key={row.login}>
                  <td className="min-w-40">
                    <span className="flex flex-col">
                      <span className="font-medium text-blask-ink">{row.displayName}</span>
                      <span className="font-mono text-sm text-blask-graphite">{row.login}</span>
                    </span>
                  </td>
                  <td data-label="Wynik">
                    <span className={`blask-chip ${OUTCOME_CHIP[row.outcome]}`}>
                      {OUTCOME_LABEL[row.outcome]}
                    </span>
                  </td>
                  <td data-label="Szczegóły" className="text-sm">
                    {row.message}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </div>
    </Dialog>
  )
}
