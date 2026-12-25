'use client'
import { useState } from 'react'
import { LifeBuoy } from 'lucide-react'
import Sidebar from '@/components/layout/Sidebar'
import Navbar from '@/components/layout/Navbar'
import { EmptyState, Loading, PageHeader, StatusBadge } from '@/components/ui'
import { errorText, formatDateTime, Modal, StaffRole, useRoleGate } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { Conversation, ErrorBox, useApi } from './shared'

function Ticket({ id, onClose, onChange }: { id: number; onClose: () => void; onChange: () => void }) {
  const { data: ticket, error, load } = useApi(`/support/${id}`, 'Could not load this request.')
  const setStatus = async (status: string) => {
    try { await api.put(`/support/${id}/status`, { status }); toast.success(status === 'RESOLVED' ? 'Marked as resolved' : 'Reopened'); onChange(); onClose() } catch (e) { toast.error(errorText(e)) }
  }
  return (
    <Modal title={ticket?.subject || 'Support request'} onClose={onClose} wide><div className="ui-modal-body">{error ? <ErrorBox text={error} /> : !ticket ? <Loading /> : <>
      <p className="ui-card-sub" style={{ marginBottom: 16 }}>{ticket.studentName} · {ticket.studentEmail}</p>
      <Conversation ticket={ticket} mine="staff" onReply={async body => { await api.post(`/support/${id}/reply`, { body }); await load(); onChange() }} /></>}</div>
      {ticket && <div className="ui-modal-foot"><button className="ui-btn ui-btn-secondary" onClick={() => setStatus(ticket.status === 'OPEN' ? 'RESOLVED' : 'OPEN')}>{ticket.status === 'OPEN' ? 'Mark as resolved' : 'Reopen'}</button></div>}
    </Modal>
  )
}

export default function SupportInbox({ role }: { role: StaffRole }) {
  const allowed = useRoleGate(role)
  const [status, setStatus] = useState('OPEN')
  const { data: tickets, error, load } = useApi<any[]>(allowed ? `/support?status=${status}` : null, 'Could not load requests.')
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className="min-h-screen bg-mesh"><Sidebar role={role} /><Navbar title="Support" /><main className="page-content">
      <PageHeader eyebrow="Help desk" title="Support requests" description="Questions and problems raised by students." />
      <div className="ui-tabs" role="tablist" aria-label="Request status" style={{ marginBottom: 20 }}>{[['OPEN', 'Open'], ['RESOLVED', 'Resolved']].map(([k, l]) => <button key={k} role="tab" aria-selected={status === k} className="ui-tab" onClick={() => setStatus(k)}>{l}</button>)}</div>
      {error ? <ErrorBox text={error} /> : !tickets ? <Loading label="Loading requests" /> : tickets.length === 0 ? <EmptyState icon={LifeBuoy} title={status === 'OPEN' ? 'No open requests' : 'Nothing resolved yet'} /> : (
        <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Request</th><th>Student</th>{role === 'SUPERADMIN' && <th>College</th>}<th>Last update</th></tr></thead><tbody>{tickets.map(t => <tr key={t.id}>
          <td style={{ minWidth: 200 }}><button className="ui-btn ui-btn-sm ui-btn-ghost" style={{ whiteSpace: 'normal', textAlign: 'left' }} onClick={() => setOpen(t.id)}>{t.subject}</button>{t.needsReply && status === 'OPEN' && <StatusBadge status="PENDING" label="Needs reply" />}</td>
          <td>{t.studentName}<br /><span className="ui-muted">{t.studentEmail}</span></td>{role === 'SUPERADMIN' && <td>{t.collegeName || '–'}</td>}<td>{formatDateTime(t.updatedAt)}</td></tr>)}</tbody></table></div>)}
    </main>{open && <Ticket id={open} onClose={() => setOpen(null)} onChange={load} />}</div>
  )
}
