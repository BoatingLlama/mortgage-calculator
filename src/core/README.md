# Financial calculation engine

The engine will be implemented here, independently of the interface.

Planned modules:
- `interest.js`: compounding and date-based interest accrual
- `dates.js`: payment-date generation and calendar rules
- `amortization.js`: payment schedule and payoff calculations
- `extras.js`: one-time and recurring extra payments
- `validation.js`: invalid and impossible loan configurations

No calculation is considered complete until it has automated tests and documented assumptions.
