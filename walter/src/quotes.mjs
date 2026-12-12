import { fmt, money, pct } from './logic.mjs'

// A minimum share is a discrete tier. Never interpolate an unpublished price.
export function quoteAt(q, share) {
  if (!q?.reviewed || q.expired) return null
  if (share + 1e-8 >= q.minimumShare) return q.tierPrice
  if (Math.abs(share - q.currentShare) < 1e-8) return q.currentPrice
  return null
}
export function askForTerms(s, part, moved = 0) {
  const q = part.quoteReview
  const share = part.annual ? part.share + moved / part.annual : part.share
  const quoted = quoteAt(q, share)
  const tier =
    quoted == null
      ? 'Please quote this share explicitly.'
      : 'Is ' + money(q.currency, quoted) + ' per unit still available at this share on the new drawing?'
  const context = q.reviewed
    ? 'Your 2027 quotation covers ' +
      q.vendor +
      ' rev ' +
      q.quoted +
      '. For new orders from ' +
      q.effective +
      ', please confirm rev ' +
      q.required +
      ' in writing and send a corrected quotation.'
    : 'Please confirm the latest drawing and current quotation in writing.'
  return (
    'Hi ' +
    s.person +
    ', ' +
    context +
    ' We are evaluating ' +
    pct(share, 0) +
    ' of the annual plan' +
    (part.annual ? ' (' + fmt(part.annual * share) + ' pieces)' : '') +
    '. ' +
    tier +
    ' Please include weekly capacity, delivery terms, validity and an alternative to Yantian. No award or order is authorized.'
  )
}
