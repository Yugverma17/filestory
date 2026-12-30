import { STORY_LABEL } from '../copy.ts'
import { formatFy, formatInr } from '../format/format.ts'
import { yearLink } from '../hooks.ts'
import type { CompanyView, Money } from '../types.ts'
import { Icon } from './Icon.tsx'
import { SourceList } from './SourceChip.tsx'
import { StoryParagraph } from './StoryText.tsx'
import { figureNames, yearFigures } from './yearFigures.tsx'
import { Amount, YearMarks } from './YearParts.tsx'

function ShortAmount({ money }: { money: Money | null }) {
  return (
    <span className={money && money.inr < 0 ? 'is-loss' : undefined}>
      {money ? formatInr(money.inr) : 'No figure'}
    </span>
  )
}

// on a phone the story of each year and its row of the table are one list.
// the figures and a headline show first, and the rest opens on tap
export function YearList({ view }: { view: CompanyView }) {
  const names = figureNames(view.years)
  return (
    <section className="year-list" aria-labelledby="year-list-title">
      <h3 id="year-list-title">Year by year</h3>
      <p className="story-label">{STORY_LABEL}</p>
      <div className="year-list-head" aria-hidden="true">
        <span>Year</span>
        <span>Revenue</span>
        <span>Profit</span>
      </div>
      <ol>
        {yearFigures(view).map(({ year, margin, growth, profitChange, sourceIds }, i) => {
          const story = view.yearStories[i]
          const name = formatFy(year.financialYear)
          const hasAccounts = year.state !== 'missing'
          return (
            <li key={year.financialYear} className={year.flagged ? 'is-flagged' : undefined}>
              <details>
                <summary>
                  <strong>{name}</strong>
                  {hasAccounts && (
                    <>
                      <ShortAmount money={year.revenue} />
                      <ShortAmount money={year.profit} />
                    </>
                  )}
                  <Icon name="chevron" />
                  <span className="year-list-headline">
                    {year.flagged && <Icon name="alert" size={13} />}
                    {story.headline}
                  </span>
                </summary>
                <StoryParagraph sentences={story.sentences} />
                {hasAccounts && (
                  <dl>
                    <dt>Revenue</dt>
                    <dd>
                      <Amount money={year.revenue} />
                    </dd>
                    <dt>Profit</dt>
                    <dd>
                      <Amount money={year.profit} />
                    </dd>
                    <dt>{names.margin}</dt>
                    <dd>{margin}</dd>
                    <dt>{names.growth}</dt>
                    <dd>{growth}</dd>
                    <dt>{names.profitChange}</dt>
                    <dd>{profitChange}</dd>
                    <dt>Source</dt>
                    <dd>
                      <SourceList ids={sourceIds} /> <YearMarks year={year} />
                    </dd>
                  </dl>
                )}
                <a className="text-link" href={yearLink(year.financialYear)}>
                  <Icon name="trail" size={14} />
                  Audit trail
                  <span className="sr-only"> for {name}</span>
                </a>
              </details>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
