/**
 * Every idea the project has checked on past prices and what the check showed,
 * in plain words. The figures are copied from the files named in `source`
 * (research/results), so a card can be checked against the run behind it.
 */
export type RuleStatus = 'live' | 'paper' | 'rejected'

/** How sure we are. From the score: 3 or more is very sure, 2 to 3 fairly sure, below 2 not sure. */
export type Sure = 'very sure' | 'fairly sure' | 'not sure'

export interface TestedRule {
  id: string
  status: RuleStatus
  /** What kind of idea it is, or how long a trade lasts. */
  kind: string
  /** How sure we are, in plain words. */
  strength: Sure | string
  /** The raw score behind `strength`, where the check produced one. Shown only on request. */
  score?: string
  name: string
  /** The idea in one short sentence. */
  rule: string
  /** The first three are shown on the card. The rest fold away. */
  metrics: Array<{ label: string; value: string }>
  /** Short extra sentences, shown only on request. */
  more?: string
  periodLabel?: string
  periods?: Array<{ span: string; value: string }>
  /** The bottom line in one short sentence. */
  verdict: string
  source: string
}

export const TESTED_RULES: TestedRule[] = [
  {
    id: 'growth', status: 'live', kind: 'Monthly list', strength: 'fairly sure', score: '2.55', name: 'Growth: the 20 fastest risers',
    rule: 'Each month, hold the 20 stocks that rose most over 12 months.',
    metrics: [
      { label: 'Gain a year', value: '21.4%' },
      { label: 'Biggest drop', value: '−44.4%' },
      { label: 'Beat the market by', value: '+10.4%' },
    ],
    more: 'We pick from the 500 most traded stocks. At most 4 come from one sector.',
    periodLabel: 'Gain a year',
    periods: [{ span: '2011–19', value: '14.5%' }, { span: '2020–22', value: '33.3%' }, { span: '2023–26', value: '29.3%' }],
    verdict: 'Our best idea, but expect to lose close to half at some point.',
    source: 'summary.json, avoid-after-split.json',
  },
  {
    id: 'growth-funds', status: 'live', kind: 'Monthly list', strength: 'fairly sure', name: 'Growth with gold, bonds and US shares',
    rule: 'Put 70% in the Growth stocks and 30% in gold, bond and US funds.',
    metrics: [
      { label: 'Gain a year', value: '19.6%' },
      { label: 'Biggest drop', value: '−29.5%' },
      { label: 'Worst year', value: '−13.7%' },
      { label: 'Gain for the risk taken', value: '0.82' },
    ],
    more: 'The 30% is split equally between a gold fund, a government bond fund and a US fund. Growth alone: biggest drop −44.4%, worst year −19.4%, gain for the risk taken 0.73.',
    periodLabel: 'Gain a year (biggest drop)',
    periods: [{ span: '2011–19', value: '14.2% (−21.6%)' }, { span: '2020–22', value: '26.0% (−27.5%)' }, { span: '2023–26', value: '27.7% (−21.0%)' }],
    verdict: 'You give up about 2% a year, and the biggest drop is a third smaller.',
    source: 'funds.json, diversifiers.json',
  },
  {
    id: 'balanced', status: 'live', kind: 'Monthly list', strength: 'not sure', score: '1.13', name: 'Balanced: rising and steady stocks',
    rule: 'Hold stocks that are both rising and steady in price.',
    metrics: [
      { label: 'Gain a year', value: '17.6%' },
      { label: 'Biggest drop', value: '−28.0%' },
      { label: 'Beat the market by', value: '+6.6%' },
    ],
    periodLabel: 'Gain a year',
    periods: [{ span: '2011–19', value: '18.3%' }, { span: '2020–22', value: '16.9%' }, { span: '2023–26', value: '16.5%' }],
    verdict: 'Smaller drops than Growth, but it has trailed the market since 2020.',
    source: 'summary.json, avoid-after-split.json',
  },
  {
    id: 'defensive', status: 'live', kind: 'Monthly list', strength: 'not sure', score: '0.14', name: 'Defensive: the 20 steadiest stocks',
    rule: 'Hold the 20 stocks whose prices swing the least.',
    metrics: [
      { label: 'Gain a year', value: '13.6%' },
      { label: 'Biggest drop', value: '−26.1%' },
      { label: 'Beat the market by', value: '+2.5%' },
    ],
    more: 'We pick from the 500 most traded stocks. It stays as a choice for people who want the smallest swings.',
    periodLabel: 'Gain a year',
    periods: [{ span: '2011–19', value: '15.2%' }, { span: '2020–22', value: '13.1%' }, { span: '2023–26', value: '10.3%' }],
    verdict: 'It did not clearly beat the market, but its swings are the smallest.',
    source: 'summary.json, avoid-after-split.json',
  },
  {
    id: 'results', status: 'live', kind: 'Held about 3 months', strength: 'fairly sure: strong in the past, weaker since 2019', score: '8.06', name: 'Buy after strong results',
    rule: 'Buy a stock that jumps 8% or more on results, and hold about 3 months.',
    metrics: [
      { label: 'Gain a year', value: '29.3%' },
      { label: 'Biggest drop', value: '−51.7%' },
      { label: 'Beat the market by, a trade', value: '+3.75%' },
      { label: 'Trades checked', value: '2,753' },
    ],
    more: 'The jump is over the two trading days around results, on 3 times the usual trading. We pick from the 750 most traded stocks and skip the weakest fifth. Buy the next trading day after 3 pm and hold 60 trading days. There is no price to sell at if it falls: that made results worse. Gain a year and biggest drop are for 20 stocks held at a time, after tax. The gain a trade has shrunk since 2019.',
    periodLabel: 'Beat the market by, a trade (score)',
    periods: [{ span: '2011–19', value: '+4.8% (7.85)' }, { span: '2020–22', value: '+2.0% (1.77)' }, { span: '2023–26', value: '+2.9% (3.38)' }],
    verdict: 'Our best-proven buy, but it falls as hard as the market does.',
    source: 'positional.json, stops-targets.json',
  },
  {
    id: 'dividend', status: 'paper', kind: 'Held about 2 weeks', strength: 'not sure now: strong in the past, weak since 2023', score: '7.91', name: 'Buy before a big dividend',
    rule: 'Buy when a big dividend is announced, and sell the day before its date.',
    metrics: [
      { label: 'Gain a year', value: '14.5%' },
      { label: 'Biggest drop', value: '−21.6%' },
      { label: 'Beat the market by, a trade', value: '+2.0%' },
      { label: 'Trades checked', value: '1,031' },
    ],
    more: 'Big means 2% or more of the share price. Buy the next trading day. Holding through the date lost money after tax. Companies now give less notice, so there are fewer trades. Gain a year and biggest drop are for 10 stocks held at a time, after tax. The beat-the-market figure is for dividends of 2% to 4%.',
    periodLabel: 'Gain a year',
    periods: [{ span: '2011–19', value: '16.0%' }, { span: '2020–22', value: '17.5%' }, { span: '2023–26', value: '8.8%' }],
    verdict: 'It works only if you sell before the dividend date.',
    source: 'dividend-and-dip.json',
  },
  {
    id: 'split', status: 'paper', kind: 'Held about 2 weeks', strength: 'fairly sure: few trades a year', score: '4.12', name: 'Buy before a share split',
    rule: 'Buy when a share split is announced, and sell the day before it.',
    metrics: [
      { label: 'Beat the market by, a trade', value: '+2.1%' },
      { label: 'Trades that made money', value: '54.6%' },
      { label: 'Worst trade', value: '−19.4%' },
      { label: 'Trades checked', value: '231' },
    ],
    more: 'Buy near the close the next trading day. Sell at the close before the split date. There are only about 15 trades a year, so our own record builds slowly.',
    periodLabel: 'Beat the market by, top 500 (score)',
    periods: [{ span: '2011–19', value: '+1.8% (3.48)' }, { span: '2020–22', value: '+2.2% (1.56)' }, { span: '2023–26', value: '+1.7% (2.06)' }],
    verdict: 'Shares lag after a split, so we always sell before it.',
    source: 'splits.json',
  },
  {
    id: 'listing', status: 'paper', kind: 'Warning, and a buy held about 1 month', strength: 'very sure of the warning, not sure of the buy', name: 'New listings: when early investors can sell',
    rule: 'New shares often fall just before early investors can start selling.',
    metrics: [
      { label: 'Behind the market before day 30', value: '−1.6%' },
      { label: 'Behind the market before day 90', value: '−1.7%' },
      { label: 'The buy beat the market by', value: '+2.3%' },
      { label: 'Buys that made money', value: '52%' },
    ],
    more: 'Early investors can sell 30 and 90 days after a listing. Do not buy in the 5 trading days before those dates. The practice buy is 3 trading days after the 30-day date, held 20 trading days. Half the buys lose and a few big winners carry the average.',
    periodLabel: 'The buy beat the market by',
    periods: [{ span: '2011–19', value: '+2.3%' }, { span: '2020–22', value: '+0.7%' }, { span: '2023–26', value: '+2.9%' }],
    verdict: 'The warning held every time, but the buy is weak.',
    source: 'three-ideas.json',
  },
  {
    id: 'fo-ban', status: 'paper', kind: 'Day trade', strength: 'not sure', name: 'Stocks new on the ban list',
    rule: 'Sell short a stock the day it joins the ban list, and buy back that afternoon.',
    metrics: [
      { label: 'Gain a year', value: '7.8%' },
      { label: 'Biggest drop', value: '−24.0%' },
      { label: 'In 2025', value: '−3.9%' },
      { label: 'In 2024', value: '+19.7%' },
    ],
    more: 'The ban list is the exchange\'s list of stocks with too many futures and options bets (F&O). Sell short at 09:20 and buy back at 15:15 the same day. Gain a year is before tax, 2015–26.',
    verdict: 'Weak since 2025, and it only works when trading costs are very low.',
    source: 'fo-daytrade.json',
  },
  {
    id: 'growth-dip', status: 'rejected', kind: 'Monthly list add-on', strength: 'did not work', name: 'Buying Growth stocks after a dip',
    rule: 'Buy a Growth stock only after its price dips.',
    metrics: [
      { label: 'New stocks that never dipped 5%', value: '+9.0%' },
      { label: 'New stocks that did dip 5%', value: '−2.4%' },
      { label: 'Bought after an 8% fall', value: '+0.8%' },
      { label: 'Bought on any day', value: '+0.9%' },
    ],
    more: 'A dip is a fall of 5% to 12% in 5 trading days. The last two figures are the gain over the next 20 trading days.',
    verdict: 'The best stocks never dip, so waiting leaves you the weaker ones.',
    source: 'growth-dip.json',
  },
  {
    id: 'early-dippers', status: 'rejected', kind: 'Monthly list add-on', strength: 'did not work', name: 'Selling new stocks that fall early',
    rule: 'Sell a newly bought stock if it falls 5% to 10% early on.',
    metrics: [
      { label: 'Growth as it is, a year', value: '21.45%' },
      { label: 'With the early sale', value: '19.5% to 21.1%' },
    ],
    more: 'Early on means its first 10 or 20 trading days. We tried six versions. These stocks recover about as well as the rest. The sale adds charges and idle cash.',
    verdict: 'Every version made less than leaving the stocks alone.',
    source: 'sell-early-dippers.json',
  },
  {
    id: 'results-short', status: 'rejected', kind: 'Sell short', strength: 'did not work', name: 'Shorting stocks that fall on results',
    rule: 'Sell short a stock that falls 8% or more around its results.',
    metrics: [{ label: 'Versions that made money', value: 'none' }],
    more: 'This is the mirror of buying after strong results. The count is after costs.',
    verdict: 'These stocks do not keep falling enough to pay after costs.',
    source: 'three-ideas.json',
  },
  {
    id: 'second-jump', status: 'rejected', kind: 'Extra check', strength: 'did not work', name: 'Two results jumps in a row',
    rule: 'Prefer stocks that also jumped on their previous results.',
    metrics: [{ label: 'Better than a first jump', value: 'no' }],
    verdict: 'A second jump did no better than a first, so we ignore it.',
    source: 'three-ideas.json',
  },
  {
    id: 'results-dip', status: 'rejected', kind: 'Extra check', strength: 'did not work', name: 'Waiting for a dip after results',
    rule: 'After a results jump, wait for the price to fall 3% or 5% before buying.',
    metrics: [{ label: 'Better than buying the next day', value: 'no' }],
    verdict: 'The strongest trades never dip, so waiting misses them.',
    source: 'dividend-and-dip.json',
  },
  {
    id: 'stops', status: 'rejected', kind: 'Add-on', strength: 'did not work', name: 'Selling results buys at a set price',
    rule: 'Sell a results buy if it falls to a set price, or rises to a target.',
    metrics: [
      { label: 'Left alone, a year (biggest drop)', value: '30% (−52%)' },
      { label: 'Sold at 15% down, a year (biggest drop)', value: '24% (−38%)' },
    ],
    more: 'Selling at 15% down is still offered as a choice for people who want smaller drops.',
    verdict: 'Both cut the gain, and targets cut it more.',
    source: 'stops-targets.json',
  },
  {
    id: 'dividend-hold', status: 'rejected', kind: 'Held about 2 weeks', strength: 'did not work', name: 'Holding through the dividend date',
    rule: 'Buy before a big dividend, collect it, and sell 5 trading days later.',
    metrics: [
      { label: 'Gain a year', value: '2.2%' },
      { label: 'Biggest drop', value: '−46.0%' },
    ],
    more: 'Gain a year is for 10 stocks held at a time, after tax.',
    verdict: 'The price drops by about the dividend, and the dividend is taxed.',
    source: 'dividend-and-dip.json',
  },
  {
    id: 'intraday', status: 'rejected', kind: 'Same-day trades', strength: 'did not work', name: '22 same-day trading ideas',
    rule: 'Buy and sell within the day on common price patterns.',
    metrics: [
      { label: 'Ideas that made money', value: '0 of 22' },
      { label: 'Best one, a trade', value: '+0.03%' },
    ],
    more: 'Opening range, gaps, VWAP, previous high and low, last half hour, strongest and weakest stocks. Most show a real pattern before costs. The count is after costs. The best figure assumes tight costs.',
    verdict: 'Charges of 0.2% to 0.3% a trade take all the gain.',
    source: 'intraday-rules.json',
  },
  {
    id: 'daytrade-futures', status: 'rejected', kind: 'Same-day trades', strength: 'did not work', name: '59 same-day ideas in futures and on the indexes',
    rule: 'The same-day ideas again in futures, where charges are about half, and on NIFTY and BANKNIFTY.',
    metrics: [
      { label: 'Ideas that passed', value: '0 of 59' },
      { label: 'Charges a trade', value: '0.07% to 0.16%' },
    ],
    more: 'Opening range, gaps, VWAP, previous high and low, with the market, after a quiet day, with a sell price, and holding only for the night. 27 on stocks with futures, 18 on NIFTY 5-minute prices, 14 on NIFTY and BANKNIFTY futures. An idea had to make money after charges in 2015–19, 2020–22 and 2023–26.',
    verdict: 'The patterns are real but smaller than the charges. Buying a 3% gap down made money only on days the whole market fell.',
    source: 'daytrade-more.json',
  },
  {
    id: 'swing', status: 'rejected', kind: 'Held about 5 days', strength: 'did not work', name: '9 ways to buy a dip for a few days',
    rule: 'Buy a stock after a dip and sell a few days later.',
    metrics: [
      { label: 'Gain a year', value: '−1.5% to −13.2%' },
      { label: 'Biggest drop', value: '−62% to −90%' },
    ],
    more: 'Deep dips, quiet dips and quick pullbacks, with early exits, more stocks and longer holds. Gain a year is after tax.',
    verdict: 'All nine lost money, and charges alone ran 3.6% to 9.8% a year.',
    source: 'swing.json, swing-book.json',
  },
  {
    id: 'options', status: 'rejected', kind: 'Options', strength: 'did not work', name: 'Selling NIFTY options for income',
    rule: 'Sell NIFTY options each week or month to collect small payments.',
    metrics: [
      { label: 'Best version, a year', value: '6.9%' },
      { label: 'One bad month, March 2020', value: '−80.6%' },
    ],
    more: 'Strangles, condors and puts, 2% to 7% away from the price, with and without an early exit. The best version is after tax. The bad month is for a strangle 5% away.',
    verdict: 'Small steady gains, then one month takes most of the account.',
    source: 'nifty-options.json',
  },
  {
    id: 'crude', status: 'rejected', kind: 'Day trade', strength: 'did not work', name: 'Oil price moves and oil stocks',
    rule: 'Sell short oil stocks after crude oil moves 3%.',
    metrics: [
      { label: 'Producers, a trade, 2023–26', value: '−0.16%' },
      { label: 'Users, a trade, 2023–26', value: '−0.02%' },
    ],
    more: 'Short oil users after crude rises 3%, or oil producers after it falls 3%.',
    verdict: 'Only the producers idea worked, and only from 2015 to 2019.',
    source: 'crude-daytrade.json',
  },
  {
    id: 'overnight', status: 'rejected', kind: 'Overnight', strength: 'did not work', name: 'Holding NIFTY futures overnight',
    rule: 'Buy NIFTY futures at the close and sell at the next open.',
    metrics: [
      { label: 'Gain a year, before costs', value: '6.1%' },
      { label: 'Gain a year, after costs', value: '−6.3%' },
    ],
    verdict: 'The overnight gain is real but smaller than the cost of trading it.',
    source: 'global-cues.json, fo-signals.json',
  },
  {
    id: 'diversifiers', status: 'rejected', kind: 'Check', strength: 'did not work', name: 'Other stock groups as protection',
    rule: 'We checked if value, dividend and steady-stock groups move differently from Growth.',
    metrics: [
      { label: 'Moves with Growth (1 is the same)', value: '0.65 to 0.67' },
      { label: 'Gold fund, to compare', value: '−0.11' },
    ],
    verdict: 'Too close to Growth to protect it, so we used gold and bonds.',
    source: 'diversifiers.json',
  },
]

export const countByStatus = (rules: readonly TestedRule[] = TESTED_RULES): Record<RuleStatus | 'all', number> => ({
  all: rules.length,
  live: rules.filter(r => r.status === 'live').length,
  paper: rules.filter(r => r.status === 'paper').length,
  rejected: rules.filter(r => r.status === 'rejected').length,
})
