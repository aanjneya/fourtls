export const signals = {
  'SUP-0019': {
    tag: 'Price and capacity',
    key: 'Price_adjustment_notice',
    quote: 'Without your confirmation we cannot hold the production slots planned for you after Chinese New Year.',
    title: 'A price increase tied to capacity',
    fact: 'The supplier asks for a 6% increase from January, including confirmed orders. The letter cites aluminium and energy. The impeller is reinforced plastic.',
    reply:
      'Please separate energy and material costs by part, confirm the status of existing orders and price the impeller independently. Can we secure a production slot with a rolling forecast instead?',
    gate: 'Get the cost breakdown and a written capacity schedule before changing any order.',
  },
  'SUP-0010': {
    tag: 'Deadline and waiver',
    key: 'Amendment_3_redline',
    quote:
      'With the signature of this Amendment all claims of Acme under § 7 for deliveries made before the date of signature are settled and waived.',
    title: 'A renewal deadline hides a waiver',
    fact: 'The draft keeps the board price if signed by 15 December, resets the late-delivery terms and asks Acme to waive earlier claims.',
    reply:
      'Please separate the price extension from the proposed waiver of past claims. Could you confirm weekly capacity by board type and preserve our existing claims for review?',
    gate: 'Keep the waiver open for human review. The draft is unsigned.',
  },
  'SUP-0011': {
    tag: 'Cost transfer',
    key: 'OA26772654',
    quote: 'Freight, insurance and duties are prepaid by Seller and added to the invoice.',
    title: 'The delivery term changes the bill',
    fact: 'Order 4500318972 says DDP Hamburg. Its supplier acknowledgement says EXW Boise and passes freight, insurance and duties to Acme.',
    reply:
      'Please return a landed quote for Hamburg that itemizes transport, duties and insurance, and confirm what capacity is genuinely available to Acme each month.',
    gate: 'Compare total delivered cost. Do not equate nameplate output with uncommitted capacity.',
  },
  'SUP-0029': {
    tag: 'Change of scope',
    key: 'Lead_time_notice',
    quote: 'Purchase orders already confirmed keep their confirmed dates. Parts without magnets are not affected.',
    title: 'A delay with a narrow scope',
    fact: 'New magnet rotor orders from 1 January move from 63 to 77 days. Applying this notice to impellers would penalize the wrong part.',
    reply:
      'Please confirm the affected rotor references and the first order date for the revised lead time. Can you provide a separate impeller route if Yantian is unavailable?',
    gate: 'Keep earlier confirmations unchanged. Document the independent route.',
  },
  'SUP-0028': {
    tag: 'Capacity limit',
    key: 'Zawiadomienie',
    quote: 'do 15 000 szt. etykiet lub ulotek na 36 h',
    title: 'Fallback printing has a limit',
    fact: 'The maintenance notice allows up to 15,000 labels or leaflets per 36 hours on a digital line. Carton manufacturing is a separate constraint.',
    reply:
      'Please distinguish finished cartons available to ship from new production. Which quantities can be released from stock against the existing order?',
    gate: 'Verify the finished carton count and dispatch reference.',
  },
  'SUP-0018': {
    tag: 'Qualification',
    key: 'SUP-0018_Pune_Diecast_Works/profile.csv',
    quote: 'Conditional release, see PP-07.',
    title: 'A small sample needs more evidence',
    fact: 'One delivered line and a conditional release cannot establish reliable serial capacity. The approval policy changes on 14 December.',
    reply:
      'Could you supply the current signed release, revision, effective dates and capacity evidence for the housing? We will route the file to Supplier Quality for review.',
    gate: 'Hold any volume award pending written qualification and buyer clearance.',
  },
}
const examples = [
  [
    'Price and capacity',
    'Price increase tied to production slots. Confirm new prices to secure planned capacity. Aluminium and energy costs are rising.',
  ],
  [
    'Deadline and waiver',
    'Renewal expires if not signed by the deadline. Signature waives prior claims and settles damages.',
  ],
  [
    'Cost transfer',
    'Freight and duties charged to buyer, insurance and transport added to invoice. EXW instead of DDP.',
  ],
  [
    'Change of scope',
    'New lead time applies to future orders only. Parts without magnets and orders already confirmed keep the same dates.',
  ],
  [
    'Capacity limit',
    'Factory maintenance downtime means digital printing and available stock are limited. Alternate physical capacity is restricted.',
  ],
  [
    'Qualification',
    'Quality certification approval pending. Conditional release expired. Submit PPAP documents for supplier quality review.',
  ],
  ...Object.values(signals).map((x) => [x.tag, x.quote + ' ' + x.fact]),
]
export const tags = Object.values(signals).map((x) => x.tag)
const terms = (t) =>
  t
    .toLocaleLowerCase()
    .match(/[\p{L}\d]{3,}/gu)
    ?.filter(
      (w) =>
        ![
          'the',
          'and',
          'for',
          'are',
          'you',
          'this',
          'that',
          'with',
          'our',
          'from',
          'can',
          'would',
          'your',
          'not',
        ].includes(w),
    ) || []
// Incremental, interpretable TF-IDF nearest-prototype classifier. Does not infer intent.
export function classify(txt, feedback = []) {
  const dataset = [...examples, ...feedback.map((x) => [x.tag, x.text])]
  const df = {}
  for (const [, s] of dataset) for (const t of new Set(terms(s))) df[t] = (df[t] || 0) + 1
  function vectorize(s) {
    const v = new Map()
    for (const t of terms(s)) v.set(t, (v.get(t) || 0) + 1)
    let size = 0
    for (let [t, count] of v) {
      let n = (1 + Math.log(count)) * (1 + Math.log((1 + dataset.length) / (1 + (df[t] || 0))))
      size += n * n
      v.set(t, n)
    }
    for (let [t, n] of v) v.set(t, n / Math.sqrt(size || 1))
    return v
  }
  let x = vectorize(txt)
  const result = dataset
    .map(([tag, s], i) => {
      const a = vectorize(s)
      return { tag, match: [...x].reduce((tot, [t, n]) => tot + n * (a.get(t) || 0), 0), i }
    })
    .sort((a, b) => b.match - a.match || b.i - a.i)[0]
  if (!result || result.match < 0.08) return { tag: null, match: 0 }
  return result
}
