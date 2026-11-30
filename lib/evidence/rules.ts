/**
 * Every rule the project has tested and what the test showed. The figures
 * are copied from the files named in `source` (research/results), so a card
 * can be checked against the run that produced it.
 */
export type RuleStatus = 'live' | 'paper' | 'rejected'

export interface TestedRule {
  id: string
  status: RuleStatus
  /** What kind of rule it is and how long a trade lasts. */
  kind: string
  /** How strong the evidence is, in a word or two. */
  strength: string
  name: string
  /** The rule in one or two plain sentences. */
  rule: string
  metrics: Array<{ label: string; value: string }>
  periodLabel?: string
  periods?: Array<{ span: string; value: string }>
  /** The honest summary: what to make of it. */
  verdict: string
  source: string
}

export const TESTED_RULES: TestedRule[] = [
  {
    id: 'growth', status: 'live', kind: 'Monthly Plan', strength: 'the strongest we have', name: 'Growth: the 20 strongest stocks',
    rule: 'Once a month, hold the 20 stocks with the strongest 12-month trend among the 500 most traded. At most 4 from one sector.',
    metrics: [
      { label: 'Return a year after charges and tax', value: '21.4%' },
      { label: 'Worst fall from a high', value: '−44.4%' },
      { label: 'Ahead of holding all 500 equally, a year', value: '+10.4%' },
      { label: 'Luck score of that lead', value: '2.55' },
    ],
    periodLabel: 'Return a year after charges and tax',
    periods: [{ span: '2011–19', value: '14.5%' }, { span: '2020–22', value: '33.3%' }, { span: '2023–26', value: '29.3%' }],
    verdict: 'The best rule we have, but the luck score is under 3 and the falls are deep. Expect to lose close to half at some point.',
    source: 'summary.json, avoid-after-split.json',
  },
  {
    id: 'growth-funds', status: 'live', kind: 'Monthly Plan', strength: 'moderate', name: 'Growth with 30% in gold, bond and US funds',
    rule: '70% in the Growth stocks. 30% split equally between a gold fund, a government bond fund and a US fund.',
    metrics: [
      { label: 'Return a year after charges and tax', value: '19.6%' },
      { label: 'Worst fall (Growth alone −44.4%)', value: '−29.5%' },
      { label: 'Worst calendar year (Growth alone −19.4%)', value: '−13.7%' },
      { label: 'Return for the risk taken (Growth alone 0.73)', value: '0.82' },
    ],
    periodLabel: 'Return a year (worst fall)',
    periods: [{ span: '2011–19', value: '14.2% (−21.6%)' }, { span: '2020–22', value: '26.0% (−27.5%)' }, { span: '2023–26', value: '27.7% (−21.0%)' }],
    verdict: 'Gives up about 2% a year to cut the worst fall by a third. The easier version to live with.',
    source: 'funds.json, diversifiers.json',
  },
  {
    id: 'balanced', status: 'live', kind: 'Monthly Plan', strength: 'weak', name: 'Balanced: strong and steady stocks',
    rule: 'Stocks ranked on the average of how strong their trend is and how steady their price is.',
    metrics: [
      { label: 'Return a year after charges and tax', value: '17.6%' },
      { label: 'Worst fall from a high', value: '−28.0%' },
      { label: 'Ahead of holding all 500 equally, a year', value: '+6.6%' },
      { label: 'Luck score of that lead', value: '1.13' },
    ],
    periodLabel: 'Return a year after charges and tax',
    periods: [{ span: '2011–19', value: '18.3%' }, { span: '2020–22', value: '16.9%' }, { span: '2023–26', value: '16.5%' }],
    verdict: 'Smaller falls than Growth, but it has trailed a plain basket of all 500 stocks since 2020.',
    source: 'summary.json, avoid-after-split.json',
  },
  {
    id: 'defensive', status: 'live', kind: 'Monthly Plan', strength: 'none', name: 'Defensive: the 20 steadiest stocks',
    rule: 'The 20 stocks whose prices move the least among the 500 most traded.',
    metrics: [
      { label: 'Return a year after charges and tax', value: '13.6%' },
      { label: 'Worst fall from a high', value: '−26.1%' },
      { label: 'Ahead of holding all 500 equally, a year', value: '+2.5%' },
      { label: 'Luck score of that lead', value: '0.14' },
    ],
    periodLabel: 'Return a year after charges and tax',
    periods: [{ span: '2011–19', value: '15.2%' }, { span: '2020–22', value: '13.1%' }, { span: '2023–26', value: '10.3%' }],
    verdict: 'No evidence it beats simply holding everything. Kept as a choice for readers who want the smallest swings.',
    source: 'summary.json, avoid-after-split.json',
  },
  {
    id: 'results', status: 'live', kind: 'Signal · about 3 months', strength: 'strong', name: 'Results buys',
    rule: 'A stock rises 8% or more over the two sessions around its results on 3 times its usual trading, among the 750 most traded and not in the weakest fifth. Buy the next session after 3 pm and hold 60 sessions.',
    metrics: [
      { label: 'Gain above the average stock, a trade', value: '+4.5%' },
      { label: 'Luck score, 2,751 trades', value: '9.26' },
      { label: 'Trades that made money', value: '58.7%' },
      { label: 'Book of 20, a year after tax (worst fall)', value: '29.3% (−51.7%)' },
    ],
    periodLabel: 'Gain above the average stock, a trade (luck score)',
    periods: [{ span: '2011–19', value: '+4.8% (7.85)' }, { span: '2020–22', value: '+2.0% (1.77)' }, { span: '2023–26', value: '+2.9% (3.38)' }],
    verdict: 'The best-proven signal. The gain a trade has shrunk since 2019, and the book falls as hard as the market does. The rule has no stop: stops and targets made it worse.',
    source: 'positional.json, avoid-after-split.json, stops-targets.json',
  },
  {
    id: 'dividend', status: 'paper', kind: 'Signal · about 2 weeks', strength: 'good, building a record', name: 'Dividend buys',
    rule: 'A dividend worth 2% or more of the share price is announced with its date. Buy the next session and sell the day before the dividend date.',
    metrics: [
      { label: 'Gain above the average stock, a trade (2% to 4%)', value: '+2.0%' },
      { label: 'Luck score, 1,031 trades', value: '7.91' },
      { label: 'Book of 10, a year after tax', value: '14.5%' },
      { label: 'Book of 10, worst fall', value: '−21.6%' },
    ],
    periodLabel: 'Book of 10, return a year after tax',
    periods: [{ span: '2011–19', value: '16.0%' }, { span: '2020–22', value: '17.5%' }, { span: '2023–26', value: '8.8%' }],
    verdict: 'Works before the dividend date only. Holding through the date to collect the dividend lost money after tax. Companies now give less notice, so there are fewer trades.',
    source: 'dividend-and-dip.json',
  },
  {
    id: 'split', status: 'paper', kind: 'Signal · about 2 weeks', strength: 'early', name: 'Split buys',
    rule: 'A share split is announced with its date. Buy near the close the next session and sell at the close before the split date.',
    metrics: [
      { label: 'Gain above the average stock, a trade', value: '+2.1%' },
      { label: 'Luck score, 231 trades', value: '4.12' },
      { label: 'Trades that made money', value: '54.6%' },
      { label: 'Worst single trade', value: '−19.4%' },
    ],
    periodLabel: 'Gain above the average stock, top 500 (luck score)',
    periods: [{ span: '2011–19', value: '+1.8% (3.48)' }, { span: '2020–22', value: '+2.2% (1.56)' }, { span: '2023–26', value: '+1.7% (2.06)' }],
    verdict: 'About 15 trades a year, so the record builds slowly. Stocks lag after the split date, so the rule always sells before it.',
    source: 'splits.json',
  },
  {
    id: 'listing', status: 'paper', kind: 'Warning and signal · about 1 month', strength: 'warning good, buy weak', name: 'New listings: the lock-in dates',
    rule: 'Early investors can sell 30 and 90 days after a listing. Do not buy in the 5 sessions before those dates. On paper: buy 3 sessions after the 30-day date and hold 20 sessions.',
    metrics: [
      { label: 'Fall against the average stock before the 30-day date', value: '−1.6%' },
      { label: 'Fall before the 90-day date', value: '−1.7%' },
      { label: 'Paper buy: gain above the average stock', value: '+2.3%' },
      { label: 'Paper buy: trades that made money', value: '52%' },
    ],
    periodLabel: 'Paper buy: gain above the average stock',
    periods: [{ span: '2011–19', value: '+2.3%' }, { span: '2020–22', value: '+0.7%' }, { span: '2023–26', value: '+2.9%' }],
    verdict: 'The warning held in every period. The buy is weak: half the trades lose and a few big winners carry the average. It stays on paper.',
    source: 'three-ideas.json',
  },
  {
    id: 'fo-ban', status: 'paper', kind: 'Day trade · short', strength: 'modest, fading', name: 'Stocks entering the F&O ban list',
    rule: 'Sell short a stock at 09:20 on the day it enters the ban list and buy it back at 15:15 the same day.',
    metrics: [
      { label: 'Return a year before tax, 2015–26', value: '7.8%' },
      { label: 'Worst fall from a high', value: '−24.0%' },
      { label: 'Return in 2024', value: '+19.7%' },
      { label: 'Return in 2025', value: '−3.9%' },
    ],
    verdict: 'Weak since 2025 and only works at very low trading costs. Tracked on paper to see if it comes back.',
    source: 'fo-daytrade.json',
  },
  {
    id: 'growth-dip', status: 'rejected', kind: 'Monthly Plan add-on', strength: 'against', name: 'Buying Growth picks on a dip',
    rule: 'Buy a stock the plan holds after it falls 5% to 12% in 5 sessions, or wait for a dip before buying a new pick.',
    metrics: [
      { label: 'Growth pick bought on any day, 20 sessions', value: '+0.9%' },
      { label: 'Bought after an 8% fall, 20 sessions', value: '+0.8%' },
      { label: 'New picks that never dipped 5%', value: '+9.0%' },
      { label: 'New picks that did dip 5%', value: '−2.4%' },
    ],
    verdict: 'The dip adds nothing. The best picks are the ones that never give you a dip, so waiting for one leaves you with the weaker stocks.',
    source: 'growth-dip.json',
  },
  {
    id: 'early-dippers', status: 'rejected', kind: 'Monthly Plan add-on', strength: 'against', name: 'Selling new picks that fall early',
    rule: 'Sell a newly bought plan stock if it falls 5% to 10% in its first 10 or 20 sessions.',
    metrics: [
      { label: 'Growth as it is, a year', value: '21.45%' },
      { label: 'With the early sale, six versions', value: '19.5% to 21.1%' },
    ],
    verdict: 'Every version made less. After the fall these stocks recover about as well as the rest, and the sale adds charges and idle cash.',
    source: 'sell-early-dippers.json',
  },
  {
    id: 'results-short', status: 'rejected', kind: 'Signal · short', strength: 'against', name: 'Shorting stocks that fall on results',
    rule: 'The mirror of results buys: sell short a stock that falls 8% or more around its results.',
    metrics: [{ label: 'Versions that made money after costs', value: 'none' }],
    verdict: 'Stocks that fall on results do not keep falling in a way that pays after costs.',
    source: 'three-ideas.json',
  },
  {
    id: 'second-jump', status: 'rejected', kind: 'Signal filter', strength: 'against', name: 'A second results jump in a row',
    rule: 'Prefer results buys in stocks that also jumped on the previous quarter\'s results.',
    metrics: [{ label: 'Better than a first jump', value: 'no' }],
    verdict: 'A second jump did no better than a first one, so the rule does not use it.',
    source: 'three-ideas.json',
  },
  {
    id: 'results-dip', status: 'rejected', kind: 'Signal filter', strength: 'against', name: 'Waiting for a dip on results buys',
    rule: 'After a results jump, wait for the price to come back 3% or 5% before buying.',
    metrics: [{ label: 'Better than buying the next session', value: 'no' }],
    verdict: 'Same story as the Growth picks: the strongest trades never dip, and waiting misses them.',
    source: 'dividend-and-dip.json',
  },
  {
    id: 'stops', status: 'rejected', kind: 'Signal add-on', strength: 'against', name: 'Stops and targets on results buys',
    rule: 'Add a stop-loss or a profit target to the results buy rule.',
    metrics: [
      { label: 'No stop, a year (worst fall)', value: '30% (−52%)' },
      { label: '15% stop, a year (worst fall)', value: '24% (−38%)' },
    ],
    verdict: 'Stops cut the return and targets cut it more. A 15% loss limit is offered as an option for readers who want smaller falls.',
    source: 'stops-targets.json',
  },
  {
    id: 'dividend-hold', status: 'rejected', kind: 'Signal', strength: 'against', name: 'Holding through the dividend date',
    rule: 'Buy before a big dividend, collect it, and sell 5 sessions later.',
    metrics: [
      { label: 'Book of 10, a year after tax', value: '2.2%' },
      { label: 'Worst fall', value: '−46.0%' },
    ],
    verdict: 'The price drops by about the dividend and the dividend is taxed, so collecting it loses money.',
    source: 'dividend-and-dip.json',
  },
  {
    id: 'intraday', status: 'rejected', kind: 'Intraday', strength: 'against', name: '22 intraday rules',
    rule: 'Opening range, gaps, VWAP, previous high and low, last half hour, strongest and weakest stocks.',
    metrics: [
      { label: 'Rules that made money after costs', value: '0 of 22' },
      { label: 'Best, a trade, at tight costs', value: '+0.06%' },
    ],
    verdict: 'Most have a real pattern before costs. Charges of 0.2% to 0.3% a round trip take all of it.',
    source: 'intraday-rules.json',
  },
  {
    id: 'swing', status: 'rejected', kind: 'Swing · about 5 days', strength: 'against', name: '9 dip-buying swing books',
    rule: 'Deep dips, quiet dips and quick pullbacks, with stops, more positions and longer holds.',
    metrics: [
      { label: 'Return a year after tax', value: '−1.5% to −13.2%' },
      { label: 'Worst fall', value: '−62% to −90%' },
    ],
    verdict: 'Charges alone ran 3.6% to 9.8% of the capital a year.',
    source: 'swing.json, swing-book.json',
  },
  {
    id: 'options', status: 'rejected', kind: 'Options', strength: 'against', name: 'Selling NIFTY options for income',
    rule: 'Strangles, condors and puts, 2% to 7% away from the price, monthly and weekly, with and without a stop.',
    metrics: [
      { label: 'Best version, a year after tax', value: '6.9%' },
      { label: 'Strangle 5% away, March 2020', value: '−80.6%' },
    ],
    verdict: 'Small steady gains and then one month that takes most of the account.',
    source: 'nifty-options.json',
  },
  {
    id: 'crude', status: 'rejected', kind: 'Day trade', strength: 'against', name: 'Crude oil moves and oil stocks',
    rule: 'Short oil users after crude rises 3%, or oil producers after it falls 3%.',
    metrics: [
      { label: 'Producers rule, a trade, 2023–26', value: '−0.16%' },
      { label: 'Users rule, a trade, 2023–26', value: '−0.02%' },
    ],
    verdict: 'The producers rule worked from 2015 to 2019 only.',
    source: 'crude-daytrade.json',
  },
  {
    id: 'overnight', status: 'rejected', kind: 'Overnight', strength: 'against', name: 'Holding NIFTY futures overnight',
    rule: 'Buy the futures at the close and sell at the next open.',
    metrics: [
      { label: 'Return a year before costs', value: '6.1%' },
      { label: 'Return a year after costs', value: '−6.3%' },
    ],
    verdict: 'The overnight gain is real but smaller than the cost of trading it every night.',
    source: 'global-cues.json, fo-signals.json',
  },
  {
    id: 'diversifiers', status: 'rejected', kind: 'Check', strength: 'against', name: 'Value, dividend and low-volatility indices as protection',
    rule: 'Checked whether these move differently from Growth before building stock versions of them.',
    metrics: [
      { label: 'How closely they move with Growth (1 is the same)', value: '0.65 to 0.67' },
      { label: 'Gold fund, for comparison', value: '−0.11' },
    ],
    verdict: 'Too close to Growth to protect it. Gold and bonds do that job, so those went into the plan.',
    source: 'diversifiers.json',
  },
]

export const countByStatus = (rules: readonly TestedRule[] = TESTED_RULES): Record<RuleStatus | 'all', number> => ({
  all: rules.length,
  live: rules.filter(r => r.status === 'live').length,
  paper: rules.filter(r => r.status === 'paper').length,
  rejected: rules.filter(r => r.status === 'rejected').length,
})
