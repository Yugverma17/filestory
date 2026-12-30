import { useMemo } from 'react'
import { CompanyPage } from './components/CompanyPage.tsx'
import { ErrorBoundary, LoadError } from './components/LoadError.tsx'
import { buildCompanyView } from './processing/index.ts'

function Story({ text }: { text: string }) {
  const result = useMemo(() => buildCompanyView(text), [text])
  return result.ok ? <CompanyPage view={result.view} /> : <LoadError message={result.message} />
}

export default function App({ text }: { text: string }) {
  return (
    <ErrorBoundary>
      <Story text={text} />
    </ErrorBoundary>
  )
}
