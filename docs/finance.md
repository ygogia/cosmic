# Local finance acceptance criteria

All examples use fictional records. The library receives selected text in memory. It has no account connector, upload endpoint or model integration.

## Statement input

The [statement adapter](../adapters/statements.ts) accepts one account and one currency per import. Opening balances use minor units immediately before the first supported date. Signed amounts increase or decrease that balance. Reuse the same account and pass the previous postings to reconcile overlapping imports. The account ID and reference identify one immutable posting. Sources without stable unique references need a different adapter.

The signed format supports INR, EUR, USD and GBP with two decimal places.

```csv
Date,Reference,Description,Amount
2027-01-08,F1,School fees,-20000.00
```

The Indian example uses INR and day/month/year with exactly one populated amount column. It is a synthetic format and carries no bank-specific compatibility claim.

```csv
Transaction Date,Reference,Narration,Debit,Credit
08/01/2027,F1,School fees,20000.00,
```

Both formats require one record per line. Unsupported headers, malformed values and conflicting duplicates stop the import. Successful parsing alone cannot establish that a statement is complete.

## Calculation rules

The [finance functions](../src/finance.ts) take integer minor units. Each spending report covers one account and an inclusive posting-date range. Pass the history needed to resolve refunds, including earlier purchases. A confirmed reference assignment takes precedence over an exact merchant match. Unmatched debits are uncategorised. Unknown credits stop the report until classified. Transfers and card repayments require explicit classification. Refunds reduce the original category when posted and may make a period negative.

Net worth requires an explicit inventory of assets and liabilities valued on the same date in one currency. Shares use basis points (10,000 means full ownership). Round once at the end to the nearest minor unit, ties away from zero. Completeness is relative to the supplied inventory.

The FIRE illustration divides annual spending funded by the portfolio by a supplied annual withdrawal rate and rounds up to a whole minor unit. The example rate is fictional. The calculation uses no default rate, infers no annual spending from a partial month and makes no claim about investment returns or retirement readiness.

## Verification targets

- Parse generic signed-amount CSV and an illustrative Indian debit/credit statement. Require an explicit format, currency, account and stable reference. Reject invalid rows with a line number and no raw row contents.
- Reimporting the same records must leave balances unchanged. Conflicting references must abort the batch. Keep distinct purchases with identical amounts and dates.
- Reconcile a period's net purchases to confirmed categories, with unmatched purchases visible. Account for linked refunds in their posting period. Exclude explicitly classified transfers and card payments.
- Compute dated household net worth using ownership shares, and a FIRE scenario from explicit annual portfolio spending and a positive withdrawal rate. Reject incomplete valuations and mixed currencies.
- Persist a synthetic spending alert across restarts. Deduplicate unchanged breaches, distinguish stale inputs from recovery and allow another warning after recovery. No live delivery or background service.
