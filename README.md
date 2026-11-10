## My system: GastosKo: Personal Budget Tracker

**Developer:** Jean Mery Cernada (BSIT-3A)

### The problem in my own words
Working students and young employees in Sta. Lumina routinely run out of money before payday because they track their expenses mentally. This lack of financial visibility leads to unchecked overspending and a total absence of savings. **GastosKo will fix this by providing structured expense logging and automated tracking against strict monthly, category-specific budget limits.**

### Roles

| Role | What they can do |
| --- | --- |
| User | Manage their own transactions, establish monthly category budgets, and track real-time over-budget flags. |
| Admin | Manage default expense categories and oversee user accounts without accessing any personal financial data. |

### Resources (my database tables)

| Resource | Fields |
| --- | --- |
| users | id, name, email, password_hash, role, created_at |
| categories | id, name, created_by, created_at |
| transactions | id, user_id, category_id, type, amount, transaction_date, notes |
| monthly_budgets | id, user_id, category_id, budget_limit, month_year, created_at |

### Key feature
**The system calculates real-time amount spent versus the assigned budget limit per category for the current month and visually highlights categories that are over budget.** This computation must be enforced directly in PHP using mathematical server-side aggregation to prevent users from altering client-side variables in React and bypassing budget constraints or falsifying expense records via raw API requests.

### Rules (who can do what)
- Users can perform full CRUD transactions and modify monthly budgets exclusively for their own accounts.
- Users are completely restricted from viewing or editing the transactions, categories, or budgets belonging to other users.
- Admins can create and manage default system categories and user access logs, but are strictly barred from viewing individual transaction rows or private financial records.
