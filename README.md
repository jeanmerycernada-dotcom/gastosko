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
| users | id, name, email, password_hash, role (user / admin), status (active / disabled), created_at, last_login_at |
| categories | id, name, created_by, created_at |
| transactions | id, user_id, category_id, type, amount, transaction_date, notes |
| monthly_budgets | id, user_id, category_id, budget_limit, month_year, created_at |

A category created by an admin is a **default** category that every user can use. A category created by a user is **private** to that user. `transactions.type` is an ENUM of `income` / `expense`.

### Key feature
**The system calculates real-time amount spent versus the assigned budget limit per category for the current month and visually highlights categories that are over budget.** This computation must be enforced directly in PHP using mathematical server-side aggregation to prevent users from altering client-side variables in React and bypassing budget constraints or falsifying expense records via raw API requests.

### Rules (who can do what)
1. Users can perform full CRUD transactions and modify monthly budgets exclusively for their own accounts.
2. Users are completely restricted from viewing or editing the transactions, categories, or budgets belonging to other users.
3. Admins can create and manage default system categories and user accounts, but are strictly barred from viewing individual transaction rows or private financial records.
4. A transaction amount must be more than 0 with at most 2 decimals, its type must be `income` or `expense`, and its date must be a real date.
5. A transaction or a budget can only use a default category or a category the user created.
6. A user can have only one budget per category per month, and the budget limit must be more than 0.
7. Spent versus budget is added up by the server from the user's own expense rows; a category is over budget only when spent is more than the limit (exactly at the limit is not over), and any value the client sends for it is ignored.
8. Only the admin can change default categories, a user can only change their own, two categories cannot have the same name in the same place, and a category used by a transaction or a budget cannot be deleted.
9. Anyone who registers becomes a `user`, a disabled account cannot log in, an admin cannot disable or delete their own account, and a user account that already has records can only be disabled, not deleted.
