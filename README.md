## My system: GastosKo: Personal Budget Tracker

**Developer:** Jean Mery Cernada (BSIT-3A)

### The problem in my own words
Working students and young employees in Sta. Lumina routinely run out of money before payday because they track their expenses mentally. This lack of visibility leads to unmonitored overspending and a complete absence of financial planning. GastosKo will fix this by providing structured expense logging and automated tracking against strict monthly, category-specific budget limits.

### Roles

| Role | What they can do |
| --- | --- |
| User | Manage their own transactions, track their monthly category budgets, and view over-budget warnings. |
| Admin | Manage default expense categories and oversee user accounts without accessing personal transaction data. |

### Resources (my database tables)

| Resource | Fields |
| --- | --- |
| users | id, name, email, password_hash, role (user/admin), created_at |
| categories | id, name, created_by (user_id/null for default), created_at |
| transactions | id, user_id, category_id, type (income/expense), amount, transaction_date, notes |
| monthly_budgets | id, user_id, category_id, budget_limit, month_year, created_at |

### Key feature
**The system calculates real-time amount spent versus the assigned budget limit per category for the current month and visually highlights categories that have breached their limits.** This must be checked in PHP to ensure server-side aggregation accurately validates budget thresholds, prevents data tampering, and secures individual financial records regardless of client-side React changes.

### Rules (who can do what)
- Users can perform full CRUD operations only on their own transactions and monthly budgets.
- Admins can manage default system categories and user accounts but are strictly blocked from reading or viewing any user's personal financial transactions.
- All backend PHP endpoints must validate session data and role-based permissions before executing database queries using prepared statements.
