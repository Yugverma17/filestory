import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { fieldLabel, TIPS } from '../copy.ts'
import { countWord, formatFiled, formatFy, formatInr, formatPct } from '../format/format.ts'
import { compareLink, filingLink, useDrawerTarget, type FilingTab } from '../hooks.ts'
import { asFiled } from '../processing/rawText.ts'
import { filingTrail, yearTrail } from '../processing/trace.ts'
import type { CompanyView, Filing } from '../types.ts'
import { AuditTrail } from './AuditTrail.tsx'
import { FlagBadge, SeverityBadge, StatusBadge } from './Badge.tsx'
import { CopyButton } from './CopyButton.tsx'
import { Icon } from './Icon.tsx'
import { InspectSource } from './InspectSource.tsx'
import { SheetGrip } from './SheetGrip.tsx'
import { RevisionCompare } from './RevisionCompare.tsx'
import { Tip } from './Tip.tsx'

function CopyLink() {
  return <CopyButton label="Copy link" done="Link copied" text={() => window.location.href} />
}

function Converted({ filing, view }: { filing: Filing; view: CompanyView }) {
  const { revenue, profit } = filing
  if (!revenue && !profit) return null
  const year = view.years.find(
    (y) => y.sourceFilingId === filing.id && y.financialYear === filing.financialYear,
  )
  return (
    <section>
      <h3>Figures</h3>
      <table className="figures">
        <thead>
          <tr>
            <td />
            <th scope="col" className="num">As filed</th>
            <th scope="col" className="num">Converted</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ['Revenue', revenue],
              ['Profit', profit],
            ] as const
          ).map(
            ([name, money]) =>
              money && (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td className="num">
                    {money.originalText} {money.unit}
                  </td>
                  <td className={money.inr < 0 ? 'num is-loss' : 'num'}>
                    {money.inr < 0 && <small>loss</small>} {formatInr(money.inr)}
                  </td>
                </tr>
              ),
          )}
        </tbody>
      </table>
      {year?.marginPct.ok && <p className="quiet">Margin: {formatPct(year.marginPct.value)}</p>}
    </section>
  )
}

// already shown at the top of the drawer, or in the figures
const SHOWN_ELSEWHERE = ['id', 'form', 'filed', 'financial_year', 'unit', 'revenue', 'profit']

// names, amounts and notes, so most filings can be read without opening the source
function OtherFields({ filing }: { filing: Filing }) {
  const fields = filing.source.fields
    .filter((field) => !SHOWN_ELSEWHERE.includes(field.name))
    .map(({ name }) => ({ name, value: asFiled(filing, name) }))
    .filter((field) => field.value !== null)
  if (fields.length === 0) return null
  return (
    <section>
      <h3>As written in the file</h3>
      <dl className="other-fields">
        {fields.map(({ name, value }) => (
          <div key={name}>
            <dt>{fieldLabel(name)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

const TABS: [FilingTab, string][] = [
  ['overview', 'Overview'],
  ['source', 'Inspect source'],
  ['trail', 'Audit trail'],
]

function Tabs({ tab, onChange }: { tab: FilingTab; onChange: (tab: FilingTab) => void }) {
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    const next = (TABS.findIndex(([name]) => name === tab) + step + TABS.length) % TABS.length
    onChange(TABS[next][0])
    event.currentTarget.querySelectorAll('button')[next].focus()
  }
  return (
    <div className="tabs" role="tablist" aria-label="Views of this filing" onKeyDown={onKeyDown}>
      {TABS.map(([name, label]) => (
        <button
          key={name}
          type="button"
          role="tab"
          id={`tab-${name}`}
          aria-selected={tab === name}
          aria-controls={`panel-${name}`}
          tabIndex={tab === name ? 0 : -1}
          onClick={() => onChange(name)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

interface FilingContentProps {
  id: string
  startTab: FilingTab
  view: CompanyView
}

const nameOf = (filing: Filing) =>
  filing.financialYear ? `${filing.label}, ${formatFy(filing.financialYear)}` : filing.label

function FilingFacts({ filing, view }: { filing: Filing; view: CompanyView }) {
  const revision = view.revisions.findLast(
    (r) => r.original.recordKey === filing.recordKey || r.revised.recordKey === filing.recordKey,
  )
  return (
    <>
      <dl className="drawer-facts">
        <div>
          <dt>
            <Tip text={TIPS.filedOn}>Filed on</Tip>
          </dt>
          <dd>{formatFiled(filing.filed, filing.filedRaw)}</dd>
        </div>
        {filing.mcaForm && (
          <div>
            <dt>MCA form</dt>
            <dd>{filing.mcaForm}</dd>
          </div>
        )}
      </dl>

      {filing.problems.map((problem) => (
        <p key={problem} className="caution">
          {problem}
        </p>
      ))}

      <Converted filing={filing} view={view} />
      <OtherFields filing={filing} />

      {revision && (
        <section>
          <h3>Original and revised</h3>
          <RevisionCompare revision={revision} />
        </section>
      )}
    </>
  )
}

function FilingContent({ id, startTab, view }: FilingContentProps) {
  const [tab, setTab] = useState(startTab)
  // the address follows the tab, so a copied link opens the same view
  const changeTab = (next: FilingTab) => {
    setTab(next)
    window.history.replaceState(null, '', filingLink(id, next))
  }
  const panel = (name: FilingTab) => ({
    id: `panel-${name}`,
    role: 'tabpanel',
    'aria-labelledby': `tab-${name}`,
    hidden: tab !== name,
  })
  const records = view.register.filter((f) => f.id === id)
  const main = records.find((f) => f.status !== 'duplicate') ?? records[0]
  if (!main) {
    return (
      <div className="drawer-body">
        <h2 id="drawer-title">No filing with this ID</h2>
        <p>
          <span className="mono">{id}</span> isn’t in this file.
        </p>
      </div>
    )
  }
  // a mistake in the file can give two different filings the same id
  const different = records.filter((f) => f.status !== 'duplicate')
  const notes = view.issues.filter((i) => i.filingIds.includes(id))

  return (
    <div className="drawer-body">
      <p className="mono drawer-id">{main.id}</p>
      <h2 id="drawer-title">
        {different.length > 1 ? `${countWord(different.length)} filings share this ID` : nameOf(main)}
      </h2>
      {different.length < 2 && (
        <p className="badges">
          <StatusBadge status={main.status} />
          {main.flagged && <FlagBadge />}
        </p>
      )}
      <Tabs tab={tab} onChange={changeTab} />

      <div {...panel('overview')}>
        {different.length < 2 ? (
          <FilingFacts filing={main} view={view} />
        ) : (
          different.map((filing) => (
            <section key={filing.recordKey}>
              <h3>{nameOf(filing)}</h3>
              <FilingFacts filing={filing} view={view} />
            </section>
          ))
        )}

        {notes.length > 0 && (
          <section>
            <h3>Related notes</h3>
            <ul className="drawer-notes">
              {notes.map((note) => (
                <li key={note.id}>
                  <SeverityBadge severity={note.severity} />
                  <a href={`#${note.id}`}>{note.title}</a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div {...panel('source')}>
        <InspectSource records={records} />
      </div>
      <div {...panel('trail')}>
        {tab === 'trail' && <AuditTrail steps={filingTrail(view, id)} />}
      </div>
      <CopyLink />
    </div>
  )
}

function YearContent({ year, view }: { year: string; view: CompanyView }) {
  const result = view.years.find((y) => y.financialYear === year)
  if (!result) {
    return (
      <div className="drawer-body">
        <h2 id="drawer-title">This year isn’t covered by the file</h2>
      </div>
    )
  }
  return (
    <div className="drawer-body">
      <p className="drawer-id">Audit trail</p>
      <h2 id="drawer-title">
        {result.state === 'missing' ? `Why ${formatFy(year)} is a gap` : `How we got ${formatFy(year)}`}
      </h2>
      {result.state === 'revised' && (
        <a className="text-link" href={compareLink(year)}>
          Compare the original and revised accounts
        </a>
      )}
      <AuditTrail steps={yearTrail(view, year)} />
      <CopyLink />
    </div>
  )
}

function CompareContent({ year, view }: { year: string; view: CompanyView }) {
  const revisions = view.revisions.filter((r) => r.financialYear === year)
  const note = view.issues.find(
    (i) => i.code === 'revised-accounts' && i.financialYears.includes(year),
  )
  return (
    <div className="drawer-body">
      <h2 id="drawer-title">
        {revisions.length > 0 ? `${formatFy(year)} was revised` : 'No revised accounts for this year'}
      </h2>
      {note && (
        <p>
          {note.treatment} {note.finding}
        </p>
      )}
      {revisions.map((revision) => (
        <RevisionCompare key={revision.original.recordKey} revision={revision} />
      ))}
      <CopyLink />
    </div>
  )
}

// the open filing is kept here and not on the page, so opening one doesn't redraw everything
export function FilingDrawer({ view }: { view: CompanyView }) {
  const [target, onClose] = useDrawerTarget()
  const dialog = useRef<HTMLDialogElement>(null)
  // keeps the last filing on screen while the drawer slides away
  const [last, setLast] = useState(target)
  if (target && target !== last) setLast(target)
  const shown = target ?? last

  // counts each opening, so a filing never opens again on the tab it was left on
  const isOpen = target !== null
  const [wasOpen, setWasOpen] = useState(isOpen)
  const [timesOpened, setTimesOpened] = useState(0)
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen)
    if (isOpen) setTimesOpened(timesOpened + 1)
  }

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (target && !element.open) element.showModal()
    if (!target && element.open) element.close()
    if (target) element.scrollTop = 0
  }, [target])

  // holds the page still behind the drawer. the padding fills in for the scrollbar
  useEffect(() => {
    if (!isOpen) return
    const { documentElement: page, body } = document
    const scrollbar = window.innerWidth - page.clientWidth
    page.style.overflow = 'hidden'
    body.style.paddingRight = `${scrollbar}px`
    return () => {
      page.style.overflow = ''
      body.style.paddingRight = ''
    }
  }, [isOpen])

  return (
    <dialog
      ref={dialog}
      className="drawer"
      aria-labelledby="drawer-title"
      onClose={onClose}
      onClick={(event) => {
        // a click on the dialog itself is a click on the dark area around it
        if (event.target === dialog.current) dialog.current.close()
      }}
    >
      <div className="drawer-panel">
        <SheetGrip />
        <div className="drawer-top">
          <button
            type="button"
            className="drawer-close"
            onClick={() => dialog.current?.close()}
          >
            <Icon name="close" size={20} />
            <span className="drawer-close-word">Close</span>
          </button>
        </div>
        {shown?.kind === 'filing' && (
          <FilingContent
            key={`${timesOpened}/${shown.key}/${shown.tab}`}
            id={shown.key}
            startTab={shown.tab}
            view={view}
          />
        )}
        {shown?.kind === 'year' && <YearContent key={shown.key} year={shown.key} view={view} />}
        {shown?.kind === 'compare' && <CompareContent year={shown.key} view={view} />}
      </div>
    </dialog>
  )
}
