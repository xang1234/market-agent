-- Core metrics registry.
-- unit_class in ('currency', 'percent', 'count', 'ratio', 'duration', 'enum')
-- aggregation in ('sum', 'avg', 'point_in_time', 'ttm', 'yoy', 'qoq', 'derived')
-- interpretation in ('higher_is_better', 'lower_is_better', 'neutral')
-- canonical_source_class in ('gaap', 'ifrs', 'vendor', 'market', 'derived')

insert into metrics (metric_key, display_name, unit_class, aggregation, interpretation, canonical_source_class, definition_version, notes) values
  -- Income statement
  ('revenue',               'Revenue',                    'currency', 'sum',          'higher_is_better', 'gaap',    1, 'Total net sales or revenue for the period.'),
  ('cost_of_revenue',       'Cost of Revenue',            'currency', 'sum',          'lower_is_better',  'gaap',    1, 'Direct costs attributable to goods or services sold.'),
  ('gross_profit',          'Gross Profit',               'currency', 'sum',          'higher_is_better', 'gaap',    1, 'Revenue less cost of revenue.'),
  ('operating_expenses',    'Operating Expenses',         'currency', 'sum',          'lower_is_better',  'gaap',    1, 'Operating expenses excluding cost of revenue.'),
  ('research_and_development', 'Research and Development', 'currency', 'sum',         'neutral',          'gaap',    1, 'Research and development expense for the period (us-gaap ResearchAndDevelopmentExpense).'),
  ('sga_expense',           'Selling, General and Administrative Expense', 'currency', 'sum', 'lower_is_better', 'gaap', 1, 'Selling, general, and administrative expense for the period (us-gaap SellingGeneralAndAdministrativeExpense).'),
  ('operating_income',      'Operating Income',           'currency', 'sum',          'higher_is_better', 'gaap',    1, 'Income from operations (revenue minus cost of revenue and opex).'),
  ('net_income',            'Net Income',                 'currency', 'sum',          'higher_is_better', 'gaap',    1, 'Net income attributable to common shareholders.'),
  ('net_income_consolidated', 'Net Income Including Noncontrolling Interest', 'currency', 'sum', 'higher_is_better', 'gaap', 1, 'Consolidated net income (us-gaap ProfitLoss), including the share attributable to noncontrolling interest.'),
  ('pretax_income',         'Pretax Income',              'currency', 'sum',          'higher_is_better', 'gaap',    1, 'Income from continuing operations before income taxes, including equity-method income.'),
  ('pretax_income_before_equity_method', 'Pretax Income Before Equity-Method Income', 'currency', 'sum', 'higher_is_better', 'gaap', 1, 'Income from continuing operations before income taxes and before income from equity-method investments.'),
  ('income_tax_expense',    'Income Tax Expense',         'currency', 'sum',          'neutral',          'gaap',    1, 'Income tax expense (benefit) for the period.'),
  ('stock_based_compensation_expense', 'Stock-Based Compensation Expense', 'currency', 'sum', 'neutral', 'gaap', 1, 'Share-based compensation expense recognized (us-gaap AllocatedShareBasedCompensationExpense); can differ from the cash flow add-back.'),
  ('interest_expense',      'Interest Expense',           'currency', 'sum',          'lower_is_better',  'gaap',    1, 'Interest expense (us-gaap InterestExpense), or the nonoperating line (InterestExpenseNonoperating) for a filer that tags only that.'),
  ('ebitda',                'EBITDA',                     'currency', 'derived',      'higher_is_better', 'derived', 1, 'Earnings before interest, taxes, depreciation, and amortization.'),
  ('eps_basic',             'EPS (Basic)',                'currency', 'derived',      'higher_is_better', 'gaap',    1, 'Net income per basic share.'),
  ('eps_diluted',           'EPS (Diluted)',              'currency', 'derived',      'higher_is_better', 'gaap',    1, 'Net income per diluted share.'),
  ('weighted_average_basic_shares',   'Weighted-average basic shares', 'count', 'avg',           'neutral',     'gaap',    1, 'Basic weighted-average shares outstanding.'),
  ('weighted_average_diluted_shares', 'Weighted-average diluted shares', 'count', 'avg',           'neutral',     'gaap',    1, 'Diluted weighted-average shares outstanding.'),
  ('shares_outstanding',    'Shares outstanding',         'count',    'point_in_time', 'neutral',         'gaap',    1, 'Common shares outstanding as of a filing''s cover-page date (dei EntityCommonStockSharesOutstanding).'),
  ('ifrs.revenue',         'IFRS Revenue',              'currency', 'sum',          'higher_is_better', 'ifrs',    1, 'Revenue recognized under IFRS; kept distinct from GAAP revenue.'),
  ('ifrs.profit_loss',     'IFRS Profit/Loss',          'currency', 'sum',          'higher_is_better', 'ifrs',    1, 'Profit or loss for the period under IFRS; kept distinct from GAAP net income.'),
  ('ifrs.eps_basic',       'IFRS EPS (Basic)',          'currency', 'derived',      'higher_is_better', 'ifrs',    1, 'Basic earnings per share under IFRS.'),
  ('ifrs.eps_diluted',     'IFRS EPS (Diluted)',        'currency', 'derived',      'higher_is_better', 'ifrs',    1, 'Diluted earnings per share under IFRS.'),

  -- Balance sheet
  ('total_assets',          'Total Assets',               'currency', 'point_in_time', 'neutral',         'gaap',    1, 'Total assets at period end.'),
  ('total_liabilities',     'Total Liabilities',          'currency', 'point_in_time', 'lower_is_better', 'gaap',    1, 'Total liabilities at period end.'),
  ('total_equity',          'Stockholders'' Equity',       'currency', 'point_in_time', 'higher_is_better','gaap',    1, 'Total stockholders equity (parent) at period end.'),
  ('cash_and_equivalents',  'Cash and Equivalents',       'currency', 'point_in_time', 'higher_is_better','gaap',    1, 'Cash and cash equivalents at period end, excluding short-term investments.'),
  ('marketable_securities_current',    'Marketable Securities (Current)',    'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Marketable securities classified as current at period end.'),
  ('marketable_securities_noncurrent', 'Marketable Securities (Noncurrent)', 'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Marketable securities classified as noncurrent at period end.'),
  ('debt_securities_current',          'Debt Securities (Current)',          'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Investments in debt securities classified as current at period end.'),
  ('short_term_investments',           'Short-Term Investments',             'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Short-term investments at period end; may include time deposits.'),
  ('long_term_debt_current',           'Long-Term Debt (Current)',           'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Current portion of long-term debt at period end.'),
  ('long_term_debt_noncurrent',        'Long-Term Debt (Noncurrent)',        'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Long-term debt, excluding its current portion, at period end.'),
  ('commercial_paper',                 'Commercial Paper',                   'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Commercial paper outstanding at period end.'),
  ('short_term_borrowings',            'Short-Term Borrowings',              'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Short-term borrowings at period end.'),
  ('marketable_securities',            'Marketable Securities',              'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Marketable securities at period end, not classified as current or noncurrent (us-gaap MarketableSecurities).'),
  ('other_short_term_investments',     'Other Short-Term Investments',       'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Current investments classified as other at period end (us-gaap OtherShortTermInvestments).'),
  ('other_short_term_borrowings',      'Other Short-Term Borrowings',        'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Short-term borrowings classified as other at period end (us-gaap OtherShortTermBorrowings).'),
  ('long_term_debt_and_lease_current', 'Long-Term Debt and Lease Obligation (Current)', 'currency', 'point_in_time', 'lower_is_better', 'gaap', 1, 'Long-term debt and finance lease obligation classified as current at period end (us-gaap LongTermDebtAndCapitalLeaseObligationsCurrent).'),
  ('long_term_debt_and_lease_noncurrent', 'Long-Term Debt and Lease Obligation (Noncurrent)', 'currency', 'point_in_time', 'lower_is_better', 'gaap', 1, 'Long-term debt and finance lease obligation classified as noncurrent at period end (us-gaap LongTermDebtAndCapitalLeaseObligations).'),
  ('debt_current',                     'Debt (Current)',                     'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Short-term debt plus the current portion of long-term debt at period end (us-gaap DebtCurrent).'),
  ('finance_lease_current',            'Finance Lease Liability (Current)',  'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Finance lease liability classified as current at period end (us-gaap FinanceLeaseLiabilityCurrent, or CapitalLeaseObligationsCurrent before ASC 842). Excludes operating leases.'),
  ('finance_lease_noncurrent',         'Finance Lease Liability (Noncurrent)', 'currency', 'point_in_time', 'lower_is_better', 'gaap', 1, 'Finance lease liability classified as noncurrent at period end (us-gaap FinanceLeaseLiabilityNoncurrent, or CapitalLeaseObligationsNoncurrent before ASC 842). Excludes operating leases.'),
  ('finance_lease',                    'Finance Lease Liability',            'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Finance lease liability, current and noncurrent together, at period end (us-gaap FinanceLeaseLiability, or CapitalLeaseObligations before ASC 842). Excludes operating leases.'),
  ('convertible_debt_current',         'Convertible Debt (Current)',         'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Convertible debt classified as current at period end (us-gaap ConvertibleDebtCurrent).'),
  ('convertible_debt_noncurrent',      'Convertible Debt (Noncurrent)',      'currency', 'point_in_time', 'lower_is_better',  'gaap', 1, 'Convertible debt classified as noncurrent at period end (us-gaap ConvertibleDebtNoncurrent).'),
  ('notes_and_loans_noncurrent',       'Notes and Loans Payable (Noncurrent)', 'currency', 'point_in_time', 'lower_is_better', 'gaap', 1, 'Notes and loans payable due after one year, excluding their current portion, at period end (us-gaap LongTermNotesAndLoans).'),
  ('convertible_notes_noncurrent',     'Convertible Notes Payable (Noncurrent)', 'currency', 'point_in_time', 'lower_is_better', 'gaap', 1, 'Convertible notes payable due after one year, excluding their current portion, at period end (us-gaap ConvertibleLongTermNotesPayable).'),
  ('available_for_sale_debt_securities_current', 'Available-for-Sale Debt Securities (Current)', 'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Available-for-sale debt securities classified as current at period end (us-gaap AvailableForSaleSecuritiesDebtSecuritiesCurrent).'),
  ('available_for_sale_debt_securities_noncurrent', 'Available-for-Sale Debt Securities (Noncurrent)', 'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Available-for-sale debt securities classified as noncurrent at period end (us-gaap AvailableForSaleSecuritiesDebtSecuritiesNoncurrent).'),
  ('available_for_sale_debt_securities_excluding_accrued_interest_current', 'Available-for-Sale Debt Securities, Excluding Accrued Interest (Current)', 'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Available-for-sale debt securities, excluding accrued interest, classified as current at period end (us-gaap DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent).'),
  ('available_for_sale_debt_securities_excluding_accrued_interest_noncurrent', 'Available-for-Sale Debt Securities, Excluding Accrued Interest (Noncurrent)', 'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Available-for-sale debt securities, excluding accrued interest, classified as noncurrent at period end (us-gaap DebtSecuritiesAvailableForSaleExcludingAccruedInterestNoncurrent).'),
  ('remaining_performance_obligations', 'Remaining Performance Obligations', 'currency', 'point_in_time', 'higher_is_better', 'gaap', 1, 'Contracted revenue not yet recognized at period end.'),
  ('accounts_receivable',   'Accounts Receivable',        'currency', 'point_in_time', 'neutral',         'gaap',    1, 'Trade accounts receivable, net of allowance, classified as current at period end (us-gaap AccountsReceivableNetCurrent).'),
  ('inventory',             'Inventory',                  'currency', 'point_in_time', 'neutral',         'gaap',    1, 'Net inventory at period end (us-gaap InventoryNet).'),
  ('accounts_payable',      'Accounts Payable',           'currency', 'point_in_time', 'neutral',         'gaap',    1, 'Trade accounts payable classified as current at period end (us-gaap AccountsPayableCurrent).'),
  ('deferred_revenue',      'Deferred Revenue',           'currency', 'point_in_time', 'higher_is_better','gaap',    1, 'Current contract liabilities or deferred revenue at period end (us-gaap ContractWithCustomerLiabilityCurrent or DeferredRevenueCurrent).'),
  ('goodwill',              'Goodwill',                   'currency', 'point_in_time', 'neutral',         'gaap',    1, 'Goodwill at period end (us-gaap Goodwill).'),
  ('intangible_assets',     'Intangible Assets (Net)',    'currency', 'point_in_time', 'neutral',         'gaap',    1, 'Intangible assets, net of amortization, excluding goodwill at period end (us-gaap IntangibleAssetsNetExcludingGoodwill).'),
  ('ppe_net',               'Property, Plant and Equipment (Net)', 'currency', 'point_in_time', 'neutral', 'gaap',   1, 'Property, plant, and equipment, net of accumulated depreciation, at period end (us-gaap PropertyPlantAndEquipmentNet).'),
  ('preferred_stock',       'Preferred Stock',            'currency', 'point_in_time', 'neutral',         'gaap',    1, 'Carrying value of preferred stock at period end (us-gaap PreferredStockValue).'),
  ('noncontrolling_interest', 'Noncontrolling Interest',  'currency', 'point_in_time', 'neutral',         'gaap',    1, 'Equity attributable to noncontrolling interest at period end (us-gaap MinorityInterest).'),
  ('operating_lease_liabilities', 'Operating Lease Liabilities', 'currency', 'point_in_time', 'lower_is_better', 'gaap', 1, 'Operating lease liabilities at period end (us-gaap OperatingLeaseLiability, or sum of current and noncurrent parts).'),
  ('total_debt',            'Total Debt',                 'currency', 'point_in_time', 'lower_is_better', 'gaap',    1, 'Short-term plus long-term interest-bearing debt.'),

  -- Cash flow
  ('operating_cash_flow',   'Operating Cash Flow',        'currency', 'sum',          'higher_is_better', 'gaap',    1, 'Net cash from operating activities.'),
  ('capex',                 'Capital Expenditures',       'currency', 'sum',          'neutral',          'gaap',    1, 'Investments in property, plant, and equipment.'),
  ('stock_based_compensation', 'Stock-Based Compensation',  'currency', 'sum',          'neutral',          'gaap',    1, 'Share-based compensation added back in operating cash flow (us-gaap ShareBasedCompensation).'),
  ('depreciation_and_amortization', 'Depreciation and Amortization', 'currency', 'sum', 'neutral', 'gaap', 1, 'Depreciation, depletion and amortization added back in operating cash flow (us-gaap DepreciationDepletionAndAmortization).'),
  ('dividends_paid',        'Dividends Paid',             'currency', 'sum',          'neutral',          'gaap',    1, 'Cash dividends paid on common stock (us-gaap PaymentsOfDividendsCommonStock), or on every class of equity (PaymentsOfDividends) for a filer that tags only that.'),
  ('share_repurchases',     'Share Repurchases',          'currency', 'sum',          'neutral',          'gaap',    1, 'Cash paid to repurchase common stock (us-gaap PaymentsForRepurchaseOfCommonStock), or any equity (PaymentsForRepurchaseOfEquity) for a filer that tags only that.'),
  ('acquisitions_cash',     'Acquisitions (Cash Paid)',   'currency', 'sum',          'neutral',          'gaap',    1, 'Cash paid to acquire businesses, net of cash acquired (us-gaap PaymentsToAcquireBusinessesNetOfCashAcquired).'),
  ('free_cash_flow',        'Free Cash Flow',             'currency', 'derived',      'higher_is_better', 'derived', 1, 'Operating cash flow less capex.'),

  -- Margins
  ('gross_margin',          'Gross Margin',               'percent',  'derived',      'higher_is_better', 'derived', 1, 'Gross profit divided by revenue.'),
  ('operating_margin',      'Operating Margin',           'percent',  'derived',      'higher_is_better', 'derived', 1, 'Operating income divided by revenue.'),
  ('net_margin',            'Net Margin',                 'percent',  'derived',      'higher_is_better', 'derived', 1, 'Net income divided by revenue.'),
  ('ebitda_margin',         'EBITDA Margin',              'percent',  'derived',      'higher_is_better', 'derived', 1, 'EBITDA divided by revenue.'),

  -- Returns
  ('roe',                   'Return on Equity',           'percent',  'derived',      'higher_is_better', 'derived', 1, 'Net income divided by average shareholders equity.'),
  ('roa',                   'Return on Assets',           'percent',  'derived',      'higher_is_better', 'derived', 1, 'Net income divided by average total assets.'),
  ('roic',                  'Return on Invested Capital', 'percent',  'derived',      'higher_is_better', 'derived', 1, 'NOPAT divided by average invested capital.'),

  -- Liquidity and leverage
  ('current_ratio',         'Current Ratio',              'ratio',    'derived',      'higher_is_better', 'derived', 1, 'Current assets divided by current liabilities.'),
  ('quick_ratio',           'Quick Ratio',                'ratio',    'derived',      'higher_is_better', 'derived', 1, 'Liquid current assets divided by current liabilities.'),
  ('debt_to_equity',        'Debt / Equity',              'ratio',    'derived',      'lower_is_better',  'derived', 1, 'Total debt divided by total equity.'),
  ('debt_to_assets',        'Debt / Assets',              'ratio',    'derived',      'lower_is_better',  'derived', 1, 'Total debt divided by total assets.'),
  ('interest_coverage',     'Interest Coverage',          'ratio',    'derived',      'higher_is_better', 'derived', 1, 'Operating income divided by interest expense.'),

  -- Valuation multiples
  ('pe_ratio',              'Price / Earnings',           'ratio',    'derived',      'neutral',          'derived', 1, 'Price per share divided by trailing EPS (diluted).'),
  ('forward_pe_ratio',      'Forward Price / Earnings',   'ratio',    'derived',      'neutral',          'derived', 1, 'Price per share divided by forward consensus EPS.'),
  ('pb_ratio',              'Price / Book',               'ratio',    'derived',      'neutral',          'derived', 1, 'Price per share divided by book value per share.'),
  ('ps_ratio',              'Price / Sales',              'ratio',    'derived',      'neutral',          'derived', 1, 'Market cap divided by trailing revenue.'),
  ('ev_to_ebitda',          'EV / EBITDA',                'ratio',    'derived',      'neutral',          'derived', 1, 'Enterprise value divided by trailing EBITDA.'),
  ('peg_ratio',             'PEG',                        'ratio',    'derived',      'neutral',          'derived', 1, 'P/E divided by expected EPS growth rate.'),

  -- Market data
  ('price',                 'Price',                      'currency', 'point_in_time', 'neutral',         'market',  1, 'Last trade or quote price in the listing currency.'),
  ('market_cap',            'Market Capitalization',      'currency', 'point_in_time', 'neutral',         'derived', 1, 'Shares outstanding multiplied by price.'),
  ('enterprise_value',      'Enterprise Value',           'currency', 'derived',      'neutral',          'derived', 1, 'Market cap plus total debt less cash and equivalents.'),
  ('volume',                'Volume',                     'count',    'sum',          'neutral',          'market',  1, 'Shares traded over the period.'),
  ('dividend_per_share',    'Dividend Per Share',         'currency', 'sum',          'higher_is_better', 'gaap',    1, 'Dividends declared per share for the period.'),
  ('dividend_yield',        'Dividend Yield',             'percent',  'derived',      'higher_is_better', 'derived', 1, 'Trailing dividends per share divided by price.'),

  -- Growth
  ('revenue_growth_yoy',    'Revenue Growth (YoY)',       'percent',  'yoy',          'higher_is_better', 'derived', 1, 'Year-over-year percentage change in revenue.'),
  ('revenue_growth_qoq',    'Revenue Growth (QoQ)',       'percent',  'qoq',          'higher_is_better', 'derived', 1, 'Quarter-over-quarter percentage change in revenue.'),
  ('eps_growth_yoy',        'EPS Growth (YoY)',           'percent',  'yoy',          'higher_is_better', 'derived', 1, 'Year-over-year percentage change in diluted EPS.'),

  -- Analyst consensus (vendor)
  ('analyst_count',              'Analyst Count',  'count', 'point_in_time', 'neutral', 'vendor', 1, 'Number of analysts providing coverage.'),
  ('analyst_rating_strong_buy',  'Strong Buy',     'count', 'point_in_time', 'neutral', 'vendor', 1, 'Count of analysts rating strong buy.'),
  ('analyst_rating_buy',         'Buy',            'count', 'point_in_time', 'neutral', 'vendor', 1, 'Count of analysts rating buy.'),
  ('analyst_rating_hold',        'Hold',           'count', 'point_in_time', 'neutral', 'vendor', 1, 'Count of analysts rating hold.'),
  ('analyst_rating_sell',        'Sell',           'count', 'point_in_time', 'neutral', 'vendor', 1, 'Count of analysts rating sell.'),
  ('analyst_rating_strong_sell', 'Strong Sell',    'count', 'point_in_time', 'neutral', 'vendor', 1, 'Count of analysts rating strong sell.'),

  -- Analyst price targets (vendor)
  ('price_target_low',           'Price Target Low',  'currency', 'point_in_time', 'neutral', 'vendor', 1, 'Lowest analyst price target.'),
  ('price_target_mean',          'Price Target Mean', 'currency', 'point_in_time', 'neutral', 'vendor', 1, 'Mean analyst price target.'),
  ('price_target_high',          'Price Target High', 'currency', 'point_in_time', 'neutral', 'vendor', 1, 'Highest analyst price target.'),

  -- Momentum and technical signals (vendor; xang1234/stock-screener weekly-reference feed)
  ('rsi_14',                'RSI (14)',                   'ratio',    'point_in_time', 'neutral', 'vendor', 1, '14-day relative strength index.'),
  ('perf_week',             'Performance (1W)',           'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Trailing one-week price performance.'),
  ('perf_month',            'Performance (1M)',           'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Trailing one-month price performance.'),
  ('perf_quarter',          'Performance (3M)',           'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Trailing three-month price performance.'),
  ('perf_half_year',        'Performance (6M)',           'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Trailing six-month price performance.'),
  ('perf_year',             'Performance (1Y)',           'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Trailing one-year price performance.'),
  ('perf_ytd',              'Performance (YTD)',          'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Year-to-date price performance.'),
  ('sma_20',                'Price vs SMA(20)',           'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Percent distance of price from its 20-day simple moving average.'),
  ('sma_50',                'Price vs SMA(50)',           'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Percent distance of price from its 50-day simple moving average.'),
  ('sma_200',               'Price vs SMA(200)',          'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Percent distance of price from its 200-day simple moving average.'),
  ('week_52_high',          '52-Week High',               'currency', 'point_in_time', 'neutral', 'market', 1, 'Highest trade price over the trailing 52 weeks.'),
  ('week_52_low',           '52-Week Low',                'currency', 'point_in_time', 'neutral', 'market', 1, 'Lowest trade price over the trailing 52 weeks.'),
  ('week_52_high_distance', 'Distance from 52-Week High', 'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Percent distance of price below the 52-week high.'),
  ('week_52_low_distance',  'Distance from 52-Week Low',  'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Percent distance of price above the 52-week low.'),
  ('short_float',           'Short Float',                'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Shares sold short as a percent of float.'),
  ('relative_volume',       'Relative Volume',            'ratio',    'point_in_time', 'neutral', 'vendor', 1, 'Current volume relative to its average.'),
  ('avg_volume',            'Average Volume',             'count',    'avg',           'neutral', 'vendor', 1, 'Average daily share volume.'),
  ('atr_14',                'ATR (14)',                   'currency', 'point_in_time', 'neutral', 'vendor', 1, '14-day average true range in price units.'),
  ('volatility_week',       'Volatility (1W)',            'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Average daily price volatility over the past week.'),
  ('volatility_month',      'Volatility (1M)',            'percent',  'point_in_time', 'neutral', 'vendor', 1, 'Average daily price volatility over the past month.'),

  -- Institutional ownership (SEC 13F, fra-ajvd.4)
  ('institutional_ownership_pct', 'Institutional Ownership', 'percent', 'point_in_time', 'neutral', 'derived', 1, 'Percent of shares outstanding held by reporting institutions (13F).'),
  ('institutional_holders_count', 'Institutional Holders',   'count',   'point_in_time', 'neutral', 'derived', 1, 'Number of institutions reporting a position in the issuer (13F).')
on conflict (metric_key) do nothing;
