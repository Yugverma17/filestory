import { METHODOLOGY } from '../copy.ts'
import { Section } from './Section.tsx'

export function Methodology() {
  return (
    <Section id="methodology" title="Methodology and limits">
      <div className="method">
        <div>
          <h3>How this page is made</h3>
          <ul>
            {METHODOLOGY.how.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>What this page can’t tell you</h3>
          <ul>
            {METHODOLOGY.limits.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  )
}
