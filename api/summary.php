<?php
// /api/summary.php?month=YYYY-MM     (USERS ONLY)   <- THE KEY FEATURE
//   GET -> for the month (default: this month), for each category I set a budget for:
//          the limit, how much I SPENT, what is left, the percent used, and over_budget (true/false).
//
// Why this is in PHP and not in React: the numbers are added up by the database from MY transaction rows.
// There is no "spent" or "over_budget" value for a client to send, so changing variables in React,
// or sending a hand-made request, cannot hide an overspend or fake one.
require __DIR__ . '/_rules.php';

$user = require_role('user');                 // Rule 3: admins get 403 here too
$uid = $user['id'];
if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(['error' => 'Method not allowed'], 405);

$requested = query_str('month');
$ym = $requested === '' ? date('Y-m') : month_value($requested);
[$start, $end] = month_range($ym);

// Budgeted categories: limit vs the SUM of my expenses in that category in that month
$s = db()->prepare("SELECT b.id AS budget_id, b.category_id, c.name AS category, b.budget_limit,
                           COALESCE(SUM(t.amount), 0) AS spent
                    FROM monthly_budgets b
                    JOIN categories c ON c.id = b.category_id
                    LEFT JOIN transactions t ON t.user_id = b.user_id AND t.category_id = b.category_id
                         AND t.type = 'expense' AND t.transaction_date >= ? AND t.transaction_date < ?
                    WHERE b.user_id = ? AND b.month_year = ?
                    GROUP BY b.id, b.category_id, c.name, b.budget_limit
                    ORDER BY c.name");
$s->execute([$start, $end, $uid, $ym]);

$categories = [];
$budgetedC = 0; $spentC = 0; $overCount = 0;
foreach ($s->fetchAll() as $r) {
    $limitC = (int)round((float)$r['budget_limit'] * 100);       // cents, so there are no decimal rounding surprises
    $spent = (int)round((float)$r['spent'] * 100);
    $over = $spent > $limitC;                                     // exactly at the limit is NOT over
    $percent = $limitC > 0 ? round($spent / $limitC * 100, 1) : 0.0;
    $status = $over ? 'over' : ($percent >= NEAR_BUDGET_PERCENT ? 'near' : 'ok');
    $budgetedC += $limitC; $spentC += $spent; if ($over) $overCount++;
    $categories[] = [
        'budget_id'    => (int)$r['budget_id'],
        'category_id'  => (int)$r['category_id'],
        'category'     => $r['category'],
        'budget_limit' => $limitC / 100,
        'spent'        => $spent / 100,
        'remaining'    => ($limitC - $spent) / 100,
        'percent'      => (float)$percent,
        'over_budget'  => $over,
        'status'       => $status,                                // 'ok' | 'near' | 'over'  (React only paints it)
    ];
}

// Expenses in categories that have NO budget this month (so nothing is hidden)
$u = db()->prepare("SELECT c.id AS category_id, c.name AS category, SUM(t.amount) AS spent
                    FROM transactions t JOIN categories c ON c.id = t.category_id
                    WHERE t.user_id = ? AND t.type = 'expense' AND t.transaction_date >= ? AND t.transaction_date < ?
                      AND t.category_id NOT IN (SELECT category_id FROM monthly_budgets WHERE user_id = ? AND month_year = ?)
                    GROUP BY c.id, c.name
                    ORDER BY spent DESC");
$u->execute([$uid, $start, $end, $uid, $ym]);
$unbudgeted = array_map(fn($r) => [
    'category_id' => (int)$r['category_id'], 'category' => $r['category'], 'spent' => (float)$r['spent'],
], $u->fetchAll());

// Money in and out for the whole month
$t = db()->prepare("SELECT COALESCE(SUM(CASE WHEN type = 'income'  THEN amount END), 0) AS income,
                           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expense
                    FROM transactions WHERE user_id = ? AND transaction_date >= ? AND transaction_date < ?");
$t->execute([$uid, $start, $end]);
$tot = $t->fetch();

json_out([
    'month'      => $ym,
    'categories' => $categories,
    'unbudgeted' => $unbudgeted,
    'totals'     => [
        'income'          => (float)$tot['income'],
        'expense'         => (float)$tot['expense'],
        'budgeted'        => $budgetedC / 100,
        'spent_budgeted'  => $spentC / 100,
        'over_count'      => $overCount,
    ],
]);
