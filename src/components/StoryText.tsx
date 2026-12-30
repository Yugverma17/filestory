import { Fragment } from 'react'
import { TAG_LABEL } from '../copy.ts'
import type { StorySentence } from '../types.ts'
import { SourceList } from './SourceChip.tsx'
import { Tip } from './Tip.tsx'

// keeps FY2022-23 and ₹16.4 lakh from splitting over two lines
export function KeepYears({ text }: { text: string }) {
  return text
    .split(/(FY\d{4}-\d{2}|\u2212?₹[\d,]+(?:\.\d+)? (?:crore|lakh)\b)/)
    .map((piece, i) => (i % 2 === 1 ? <span key={i} className="nowrap">{piece}</span> : piece))
}

// ₹96.4 lakh, ₹77,000. small ones like "₹9 for every ₹100" are left alone
const AMOUNT = /(\u2212?₹\d[\d,]*(?:\.\d+)?(?: lakh crore| crore| lakh)|\u2212?₹\d{1,3}(?:,\d{2,3})+)/

// picks out the amounts, so the story can be skimmed
function StrongAmounts({ text }: { text: string }) {
  return text
    .split(AMOUNT)
    .map((piece, i) => (i % 2 === 1 ? <strong key={i}>{piece}</strong> : <KeepYears key={i} text={piece} />))
}

// one sentence, what kind of statement it is, and the filings behind it
export function Sentence({ sentence, strong = false }: { sentence: StorySentence; strong?: boolean }) {
  const { text, tag, formula, filingIds } = sentence
  return (
    <>
      <span className="sentence">{strong ? <StrongAmounts text={text} /> : <KeepYears text={text} />}</span>{' '}
      <span className="said">
        <span className={`tag tag-${tag}`}>
          {formula ? <Tip text={formula}>{TAG_LABEL[tag]}</Tip> : TAG_LABEL[tag]}
        </span>
        <SourceList ids={filingIds} />
      </span>
    </>
  )
}

export function StoryParagraph({ sentences }: { sentences: StorySentence[] }) {
  return (
    <p className="story-paragraph">
      {sentences.map((sentence, i) => (
        <Fragment key={i}>
          <span className="line">
            <Sentence sentence={sentence} />
          </span>{' '}
        </Fragment>
      ))}
    </p>
  )
}
