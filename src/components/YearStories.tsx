import { STORY_LABEL } from '../copy.ts'
import { formatFy } from '../format/format.ts'
import { yearLink } from '../hooks.ts'
import type { YearStory } from '../types.ts'
import { Icon } from './Icon.tsx'
import { StoryParagraph } from './StoryText.tsx'

function rowClass({ flagged, state }: YearStory): string {
  if (flagged) return 'year-story is-flagged'
  return state === 'missing' ? 'year-story is-missing' : 'year-story'
}

export function YearStories({ stories }: { stories: YearStory[] }) {
  return (
    <section className="year-stories" aria-labelledby="year-stories-title">
      <h3 id="year-stories-title">Year by year</h3>
      <p className="story-label">{STORY_LABEL}</p>
      <ol>
        {stories.map((story) => (
          <li key={story.financialYear} className={rowClass(story)}>
            <div>
              <h4>
                <span className="year-story-year">{formatFy(story.financialYear)}</span>
                <span className="year-story-headline">
                  {story.flagged && <Icon name="alert" size={14} />}
                  {story.headline}
                </span>
              </h4>
              <a className="text-link" href={yearLink(story.financialYear)}>
                <Icon name="trail" size={14} />
                Audit trail
                <span className="sr-only"> for {formatFy(story.financialYear)}</span>
              </a>
            </div>
            <StoryParagraph sentences={story.sentences} />
          </li>
        ))}
      </ol>
    </section>
  )
}
