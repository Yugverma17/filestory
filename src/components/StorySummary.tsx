import { STORY_LABEL } from '../copy.ts'
import type { StorySentence } from '../types.ts'
import { Sentence } from './StoryText.tsx'

export function StorySummary({ story }: { story: StorySentence[] }) {
  return (
    <section className="story" aria-labelledby="story-title">
      <h2 id="story-title" className="eyebrow">
        The story
      </h2>
      <ul className="story-points">
        {story.map((sentence) => (
          <li key={sentence.text}>
            <Sentence sentence={sentence} strong />
          </li>
        ))}
      </ul>
      <p className="story-label">{STORY_LABEL}</p>
    </section>
  )
}
