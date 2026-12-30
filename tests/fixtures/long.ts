// long histories are made here so that a 1 MB file doesn't have to sit in the repo

const FORMS = ['Director joined', 'Director left', 'Share allotment', 'Loan registered', 'Loan repaid', 'Auditor changed']
const FIRST_YEAR = 1992

const two = (n: number) => String(n).padStart(2, '0')

export function longHistory(count: number, years = 32): string {
  const filings: object[] = []
  for (let y = 0; y < years; y++) {
    const start = FIRST_YEAR + y
    const financial_year = `${start}-${two((start + 1) % 100)}`
    filings.push(
      { id: `ACC${start}`, form: 'Accounts', filed: `${start + 1}-10-30`, financial_year, unit: 'lakhs', revenue: 100 + y * 10, profit: 10 + y },
      { id: `RET${start}`, form: 'Annual return', filed: `${start + 1}-12-01`, financial_year, shareholders: 2 + y },
    )
  }
  for (let i = 0; filings.length < count; i++) {
    const day = two((i % 28) + 1)
    const month = two((i % 12) + 1)
    const year = FIRST_YEAR + 1 + (i % years)
    const form = FORMS[i % FORMS.length]
    filings.push({
      id: `F${String(i + 1).padStart(5, '0')}`,
      form,
      filed: i % 10 === 0 && Number(day) > 12 ? `${day}/${month}/${year}` : `${year}-${month}-${day}`,
      financial_year: null,
      ...(form.startsWith('Director') && { name: `Person ${i + 1}` }),
      ...(form === 'Share allotment' && { shares: 100 + i, raised_inr: (100 + i) * 50 }),
      ...(form.startsWith('Loan') && { lender: `Bank ${i % 40}`, amount_inr: 100000 * ((i % 7) + 1) }),
    })
  }
  return JSON.stringify({ company: `Long History ${count} Private Limited`, filings: filings.slice(0, count) }, null, 1)
}
