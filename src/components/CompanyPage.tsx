import { useIsNarrow, useSectionLink } from '../hooks.ts'
import type { CompanyView } from '../types.ts'
import { Charges } from './ChargeCard.tsx'
import { CompanyHeader, DisclaimerBar } from './CompanyHeader.tsx'
import { DataNotes } from './DataNotes.tsx'
import { FilingDrawer } from './FilingDrawer.tsx'
import { FilingRegister } from './FilingRegister.tsx'
import { FinancialSection } from './FinancialSection.tsx'
import { HighlightRow } from './HighlightRow.tsx'
import { Methodology } from './Methodology.tsx'
import { PeopleAndOwnership } from './PeopleAndOwnership.tsx'
import { PriorityNotice } from './PriorityNotice.tsx'
import { StorySummary } from './StorySummary.tsx'
import { Timeline } from './Timeline.tsx'
import { TopBar } from './TopBar.tsx'

export function CompanyPage({ view }: { view: CompanyView }) {
  const narrow = useIsNarrow()
  useSectionLink()
  const priority = view.issues.find((i) => i.id === view.priorityIssueId) ?? null

  const story = <StorySummary story={view.story} />
  // with no filings there is nothing to check, so there is no notice
  const notice = view.register.length > 0 && (
    <PriorityNotice issue={priority} notes={view.issues.length} years={view.years} />
  )
  const highlights = <HighlightRow view={view} />

  return (
    <>
      <title>{`${view.company.name} | FileStory`}</title>
      <a className="skip-link" href="#main">
        Skip to the story
      </a>
      <TopBar filings={view.register} />
      <main id="main" className="wrap">
        {view.company.isFictional && <DisclaimerBar />}
        <CompanyHeader company={view.company} />
        {/* on a phone the latest figures come first, then the warning, both short enough to
            leave the start of the story on the first screen */}
        {narrow ? (
          <div className="intro">
            {highlights}
            {notice}
            {story}
          </div>
        ) : (
          <div className="intro">
            <div className="lead">
              {story}
              {notice}
            </div>
            {highlights}
          </div>
        )}
        <FinancialSection view={view} narrow={narrow} />
        <Timeline events={view.events} total={view.company.uniqueFilings} />
        <PeopleAndOwnership people={view.people} />
        <Charges charges={view.charges} />
        <DataNotes issues={view.issues} narrow={narrow} />
        <FilingRegister filings={view.register} />
        <Methodology />
      </main>
      <FilingDrawer view={view} />
    </>
  )
}
