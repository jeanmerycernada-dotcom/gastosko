# GastosKo: backend test guide (Activity #3 and #4)

## 1. Set up (once)

1. Start **Apache** and **MySQL** in XAMPP.
2. phpMyAdmin → create **your own** database (example: `jean_local`) → **Import** `database.sql`. It must finish with no errors.
3. Copy `api/config.local.example.php` to `api/config.local.php` and put the same database name in it (`config.local.php` is git-ignored).
4. Open `http://localhost/it304-3a-cernada-jean-mery/api/health.php`. You should see `"db": "ok"`.

## 2. Demo logins (all passwords are stored as bcrypt hashes)

| Email | Password | Role | Why it exists |
| --- | --- | --- | --- |
| admin@gastosko.test | admin@123 | admin | manages default categories and accounts |
| maria@gastosko.test | user@123 | user | has the sample data (24 transactions = 2 pages, 3 budgets, one over budget) |
| juan@gastosko.test | user@123 | user | "someone else's" records, used to prove Maria cannot touch them |
| ana@gastosko.test | user@123 | user | second over-budget example |
| pedro@gastosko.test | user@123 | user (disabled) | must be refused at login |

## 3. Endpoints

| File | Methods | Who |
| --- | --- | --- |
| `auth.php?action=` | `register`, `login`, `logout` (POST), `me` (GET) | everyone |
| `categories.php` | GET, POST, PUT `?id=`, DELETE `?id=` | user (own + default) and admin (default only) |
| `transactions.php` | GET (`q`, `type`, `category_id`, `month`, `from`, `to`, `page`, `per_page`), POST, PUT `?id=`, DELETE `?id=` | **user only** |
| `budgets.php` | GET (`month`), POST, PUT `?id=`, DELETE `?id=` | **user only** |
| `summary.php?month=YYYY-MM` | GET | **user only**: the key feature, spent vs budget per category |
| `users.php` | GET, POST, PUT `?id=` (status), DELETE `?id=` | **admin only** |
| `_auth.php`, `_rules.php` | (helpers, blocked by `.htaccess`) | never called directly |

Status codes used: `200` ok · `201` created · `400` missing id / unknown action · `401` not logged in · `403` wrong role · `404` not found *or not yours* · `405` method not allowed · `409` a rule is broken · `422` invalid input · `429` too many wrong logins.

## 4. Run the tests in Postman

1. Postman → **Import** → `postman/GastosKo.postman_collection.json`.
2. Open the collection → **Variables** → check `baseUrl` matches your folder name.
3. **Run collection** (Runner), keep the order, run it on a **freshly imported** database (re-import `database.sql` to reset).
4. Every request has built-in tests: green = the API answered exactly as the rule says. Take your screenshots here: one `PASS` and one `FAIL` request per rule.

Postman keeps the login cookie between requests, so the collection logs in and out as Maria and as the admin by itself.

### Rule → request → expected result

A **FAIL** request is one that *must be refused (or flagged)* by the API, so a green test on it means the rule works.

| Rule | Kind | Request | Expected status |
| --- | --- | --- | --- |
| 1. Users do full CRUD on their own transactions and budgets | ✅ PASS | List my transactions (page 1: 20 rows, more pages exist) (`GET /transactions.php`) | **200** |
|  | ✅ PASS | Create my own transaction (own category 'Coffee') (`POST /transactions.php`) | **201** |
|  | ✅ PASS | Read it back (`GET /transactions.php`) | **200** |
|  | ✅ PASS | Update my own transaction (`PUT /transactions.php`) | **200** |
|  | ✅ PASS | Delete my own transaction (`DELETE /transactions.php`) | **200** |
|  | ✅ PASS | The deleted transaction is gone (`GET /transactions.php`) | **404** |
|  | ❌ FAIL (must be refused / flagged) | Edit Juan's transaction (`PUT /transactions.php`) | **404** |
|  | ❌ FAIL (must be refused / flagged) | Delete Juan's transaction (`DELETE /transactions.php`) | **404** |
|  | ❌ FAIL (must be refused / flagged) | Edit Juan's budget (`PUT /budgets.php`) | **404** |
|  | ❌ FAIL (must be refused / flagged) | Delete Juan's budget (`DELETE /budgets.php`) | **404** |
| 2. Users cannot see or change other users' records | ❌ FAIL (must be refused / flagged) | Read Juan's transaction (id 26) (`GET /transactions.php`) | **404** |
|  | ❌ FAIL (must be refused / flagged) | Read Juan's budget (id 4) (`GET /budgets.php`) | **404** |
|  | ✅ PASS | My budget list has none of Juan's or Ana's budgets (`GET /budgets.php`) | **200** |
| 3. Admin manages default categories and accounts, never sees financial rows | ✅ PASS | Login as admin (`POST /auth.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | Admin reads transactions (`GET /transactions.php`) | **403** |
|  | ❌ FAIL (must be refused / flagged) | Admin reads one user's transaction (id 1) (`GET /transactions.php`) | **403** |
|  | ❌ FAIL (must be refused / flagged) | Admin reads budgets (`GET /budgets.php`) | **403** |
|  | ❌ FAIL (must be refused / flagged) | Admin reads the spent-vs-budget summary (`GET /summary.php`) | **403** |
|  | ✅ PASS | Admin lists categories: only DEFAULT ones, no private categories (`GET /categories.php`) | **200** |
|  | ✅ PASS | Admin creates a DEFAULT category (`POST /categories.php`) | **201** |
|  | ✅ PASS | Admin renames it (`PUT /categories.php`) | **200** |
|  | ✅ PASS | Admin deletes it (`DELETE /categories.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | Admin edits a USER's private category (Coffee, id 8) (`PUT /categories.php`) | **404** |
|  | ❌ FAIL (must be refused / flagged) | Admin deletes a default category that is in use (Food, id 1) (`DELETE /categories.php`) | **409** |
|  | ✅ PASS | Admin lists accounts: no money fields anywhere (`GET /users.php`) | **200** |
| 4. Amount > 0 (max 2 decimals), type income/expense, real date | ✅ PASS | A valid amount with 2 decimals (99.99) (`POST /transactions.php`) | **201** |
|  | ✅ PASS | Remove that test transaction (`DELETE /transactions.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | Amount of 0 (`POST /transactions.php`) | **422** |
|  | ❌ FAIL (must be refused / flagged) | Negative amount (`POST /transactions.php`) | **422** |
|  | ❌ FAIL (must be refused / flagged) | Amount with 3 decimals (`POST /transactions.php`) | **422** |
|  | ❌ FAIL (must be refused / flagged) | Amount that is not a number (`POST /transactions.php`) | **422** |
|  | ❌ FAIL (must be refused / flagged) | Type that is not income or expense (`POST /transactions.php`) | **422** |
|  | ❌ FAIL (must be refused / flagged) | A date that does not exist (2026-02-30) (`POST /transactions.php`) | **422** |
|  | ❌ FAIL (must be refused / flagged) | Missing category_id (`POST /transactions.php`) | **422** |
| 5. Only a default category or the user's own can be used | ✅ PASS | Use a DEFAULT category (Health, id 5) (`POST /transactions.php`) | **201** |
|  | ✅ PASS | Remove that test transaction (`DELETE /transactions.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | Use Juan's private category (id 9) in a transaction (`POST /transactions.php`) | **404** |
|  | ❌ FAIL (must be refused / flagged) | Use Juan's private category (id 9) in a budget (`POST /budgets.php`) | **404** |
|  | ❌ FAIL (must be refused / flagged) | Use a category that does not exist (id 9999) (`POST /transactions.php`) | **404** |
| 6. One budget per category per month, limit > 0 | ✅ PASS | Create a budget (Health, next month) (`POST /budgets.php`) | **201** |
|  | ❌ FAIL (must be refused / flagged) | The same category and month again (`POST /budgets.php`) | **409** |
|  | ❌ FAIL (must be refused / flagged) | Food already has a budget this month (sample data) (`POST /budgets.php`) | **409** |
|  | ❌ FAIL (must be refused / flagged) | Budget limit of 0 (`POST /budgets.php`) | **422** |
|  | ❌ FAIL (must be refused / flagged) | Month that is not YYYY-MM (`POST /budgets.php`) | **422** |
|  | ✅ PASS | Update my budget (same category + month is allowed) (`PUT /budgets.php`) | **200** |
|  | ✅ PASS | Delete my budget (`DELETE /budgets.php`) | **200** |
| 7. Spent vs budget is computed by the server (key feature) | ✅ PASS | Summary: Food is under budget (1450 of 3000) (`GET /summary.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | Summary flags Transport as OVER budget (650 of 500) (`GET /summary.php`) | **200** |
|  | ✅ PASS | Spending exactly AT the limit is not over (Entertainment 800 of 800) (`GET /summary.php`) | **200** |
|  | ✅ PASS | Spending in categories with no budget is still listed (`GET /summary.php`) | **200** |
|  | ✅ PASS | Summary of last month (month=prevMonth) (`GET /summary.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | Summary with an invalid month (`GET /summary.php`) | **422** |
|  | ❌ FAIL (must be refused / flagged) | A new expense that goes over budget is flagged by the server (3450 of 3000) (`POST /transactions.php`) | **201** |
|  | ❌ FAIL (must be refused / flagged) | Summary now shows Food OVER (the server added it up) (`GET /summary.php`) | **200** |
|  | ✅ PASS | Remove that test expense (`DELETE /transactions.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | The client cannot fake over_budget / spent / user_id in the request body (`POST /transactions.php`) | **201** |
|  | ✅ PASS | Remove that test expense (2) (`DELETE /transactions.php`) | **200** |
| 8. Category ownership, unique names, no delete while in use | ✅ PASS | Maria sees the default categories + her own, and not Juan's (`GET /categories.php`) | **200** |
|  | ✅ PASS | Create my own category (`POST /categories.php`) | **201** |
|  | ✅ PASS | Rename my own category (`PUT /categories.php`) | **200** |
|  | ✅ PASS | Delete my own unused category (`DELETE /categories.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | A user edits a DEFAULT category (`PUT /categories.php`) | **403** |
|  | ❌ FAIL (must be refused / flagged) | A user deletes a DEFAULT category (`DELETE /categories.php`) | **403** |
|  | ❌ FAIL (must be refused / flagged) | A category with the same name as a default one (`POST /categories.php`) | **409** |
|  | ❌ FAIL (must be refused / flagged) | Edit Juan's private category (id 9) (`PUT /categories.php`) | **404** |
|  | ❌ FAIL (must be refused / flagged) | Delete my category that transactions use (Coffee, id 8) (`DELETE /categories.php`) | **409** |
| 9. Accounts: role forced to user, disabled can't log in, admin can't remove self | ✅ PASS | Register: the role is forced to 'user' even if the body says admin (`POST /auth.php`) | **201** |
|  | ❌ FAIL (must be refused / flagged) | Register the same email twice (`POST /auth.php`) | **409** |
|  | ❌ FAIL (must be refused / flagged) | Register with a password shorter than 8 characters (`POST /auth.php`) | **422** |
|  | ❌ FAIL (must be refused / flagged) | Login with a wrong password (`POST /auth.php`) | **401** |
|  | ❌ FAIL (must be refused / flagged) | Login to a DISABLED account (Pedro) (`POST /auth.php`) | **403** |
|  | ✅ PASS | Login as Maria (user) (`POST /auth.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | Admin disables their OWN account (`PUT /users.php`) | **409** |
|  | ❌ FAIL (must be refused / flagged) | Admin deletes their OWN account (`DELETE /users.php`) | **409** |
|  | ✅ PASS | Admin disables Ana (id 4) (`PUT /users.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | Ana (now disabled) tries to log in (`POST /auth.php`) | **403** |
|  | ✅ PASS | Admin enables Ana again (`PUT /users.php`) | **200** |
|  | ✅ PASS | Admin creates an account (`POST /users.php`) | **201** |
|  | ✅ PASS | Admin deletes an account that has no records (`DELETE /users.php`) | **200** |
|  | ❌ FAIL (must be refused / flagged) | Admin deletes Maria, who has records (disable instead) (`DELETE /users.php`) | **409** |
|  | ❌ FAIL (must be refused / flagged) | Admin sends a bad status (`PUT /users.php`) | **422** |

## 5. Good to know

- **Over budget is flagged, not blocked.** In `api/_rules.php`, `BLOCK_OVER_BUDGET = false` saves an expense that goes over its limit and the server answers with `"over_budget": true`. Change it to `true` and the same request returns `409` instead.
- **Why `summary.php` can be trusted:** nothing in the request says how much was spent. The database adds up the user's own `expense` rows for that month, so changing a variable in React (or a hand-made request) cannot hide an overspend.
- **Server errors:** the browser only sees `{"error":"Server error"}`. The real message is in XAMPP's `apache/logs/error.log` (or `php/logs/php_error_log`).
