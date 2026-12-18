import { cloneElement, useEffect, useId, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight, CircleAlert, History, ShoppingBag, SlidersHorizontal, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { cashValue, dateText, money, type Operation, typeLabels } from './model'
import type { Change } from './storage'

export type Commit = (change: Change, message?: string, plan?: 'keep' | 'reset' | 'none') => Promise<void>
export const errorText = (error: unknown) => error instanceof Error ? error.message : 'Не удалось сохранить данные.'
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={'panel ' + className}>{children}</section>
}
export function Badge({ children, tone = 'accent' }: { children: ReactNode; tone?: 'accent' | 'neutral' | 'warning' }) {
  return <span className={'badge ' + tone}>{children}</span>
}
export function Metric({ label, value, note, icon, tone }: { label: string; value: ReactNode; note?: ReactNode; icon?: ReactNode; tone?: string }) {
  return <Panel className="metric">
    {icon && <span className={'icon-tile ' + (tone ?? '')}>{icon}</span>}
    <div><p>{label}</p><strong>{value}</strong>{note && <small>{note}</small>}</div>
  </Panel>
}
export function Progress({ value, label }: { value: number; label: string }) {
  const width = Math.min(100, Math.max(0, value))
  return <div className="progress" role="progressbar" aria-label={label} aria-valuenow={width}>
    <motion.div initial={false} animate={{ width: width + '%' }} />
  </div>
}
export function Empty({ title, text, icon = <History /> }: { title: string; text?: string; icon?: ReactNode }) {
  return <div className="empty"><span className="icon-tile">{icon}</span><strong>{title}</strong>{text && <p>{text}</p>}</div>
}
export function Notice({ children }: { children: ReactNode }) {
  return <div className="notice"><CircleAlert size={18} /><div>{children}</div></div>
}
export function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label>{cloneElement(children, { id })}</div>
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { if (element?.open) element.close() }
  }, [])
  return <dialog ref={dialog} className="dialog" aria-labelledby="modal-title"
    onCancel={event => { event.preventDefault(); if (!dialog.current?.querySelector('[aria-busy="true"]')) close() }}
    onClick={event => { if (event.target === event.currentTarget && !dialog.current?.querySelector('[aria-busy="true"]')) close() }}>
    <div className="dialog-body">
      <div className="spread"><h2 id="modal-title">{title}</h2><button className="icon-button" aria-label="Закрыть" onClick={() => {
        if (!dialog.current?.querySelector('[aria-busy="true"]')) close()
      }}><X size={20} /></button></div>
      {children}
    </div>
  </dialog>
}
export function ActionForm({ submit, children, button = 'Сохранить', danger = false }: {
  submit: (data: FormData) => Promise<void>; children: ReactNode; button?: string; danger?: boolean;
}) {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await submit(new FormData(event.currentTarget)) }
    catch (error) { setError(errorText(error)) }
    finally { lock.current = false; setBusy(false) }
  }
  return <form className="form" onSubmit={onSubmit} aria-busy={busy}>
    {children}
    {error && <p className="error" role="alert">{error}</p>}
    <button className={'button ' + (danger ? 'danger' : 'primary')} type="submit" disabled={busy}>
      {busy ? 'Сохранение…' : button}
    </button>
  </form>
}
export const field = (form: FormData, name: string) => String(form.get(name) ?? '').trim()

const operationIcons = { deposit: ArrowDownLeft, withdrawal: ArrowUpRight, purchase: ShoppingBag, adjustment: SlidersHorizontal }
export function OperationRow({ op, actions, partName }: { op: Operation; actions?: ReactNode; partName?: string }) {
  const Icon = operationIcons[op.type]
  const amount = cashValue(op)
  return <div className="operation-row">
    <span className={'icon-tile ' + (amount > 0 ? '' : 'violet')}><Icon size={18} /></span>
    <div className="operation-text"><strong>{typeLabels[op.type]}</strong><small>{dateText(op.date, true)} · {op.time}{partName && ' · ' + partName}{op.note && ' · ' + op.note}</small></div>
    <strong className={amount > 0 ? 'positive' : ''}>{amount > 0 ? '+' : ''}{money(amount)}</strong>
    {actions}
  </div>
}

