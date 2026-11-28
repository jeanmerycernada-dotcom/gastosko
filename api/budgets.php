<?php
// /api/budgets.php             (USERS ONLY: an admin gets 403)
//   GET   [?month=YYYY-MM]                       -> my budgets
//   GET   ?id=                                   -> one of my budgets
//   POST  {category_id, budget_limit, month_year} -> create (one budget per category per month)
//   PUT   ?id= {category_id, budget_limit, month_year} -> update one of my budgets
//   DELETE ?id=                                  -> delete one of my budgets
// (The "spent vs budget" numbers are in summary.php.)
require __DIR__ . '/_rules.php';

$user = require_role('user');                 // Rule 3
$uid = $user['id'];                           // Rules 1 and 2: always the session user
$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : null;

const BUDGET_SELECT = "SELECT b.id, b.category_id, c.name AS category, b.budget_limit, b.month_year, b.created_at
                       FROM monthly_budgets b JOIN categories c ON c.id = b.category_id";

function budget_shape(array $r): array {
    $r['id'] = (int)$r['id'];
    $r['category_id'] = (int)$r['category_id'];
    $r['budget_limit'] = (float)$r['budget_limit'];
    return $r;
}

function find_my_budget(int $id, int $uid): ?array {
    $s = db()->prepare(BUDGET_SELECT . ' WHERE b.id = ? AND b.user_id = ?');
    $s->execute([$id, $uid]);
    $r = $s->fetch();
    return $r ? budget_shape($r) : null;
}

// Rules 4, 5, 6: checks the body and returns [category_id, budget_limit, month_year]
function budget_input(int $uid, ?int $exceptId): array {
    $in = json_in();
    $catId = id_field($in, 'category_id');
    if ($catId < 1) json_out(['error' => 'category_id is required'], 422);
    $limit = money_field($in, 'budget_limit');
    $ym = month_value(is_string($in['month_year'] ?? null) ? trim($in['month_year']) : '', 'month_year');
    if (!usable_category($catId, $uid)) json_out(['error' => 'Category not found'], 404);       // Rule 5
    // Rule 6: only one budget per category per month
    $sql = 'SELECT COUNT(*) FROM monthly_budgets WHERE user_id = ? AND category_id = ? AND month_year = ?';
    $p = [$uid, $catId, $ym];
    if ($exceptId) { $sql .= ' AND id <> ?'; $p[] = $exceptId; }
    $d = db()->prepare($sql);
    $d->execute($p);
    if ((int)$d->fetchColumn() > 0) json_out(['error' => 'You already have a budget for that category in that month'], 409);
    return [$catId, $limit, $ym];
}

switch ($method) {
    case 'GET':
        if ($id) {
            $b = find_my_budget($id, $uid);
            if (!$b) json_out(['error' => 'Budget not found'], 404);
            json_out($b);
        }
        $month = query_str('month');
        if ($month !== '') {
            $s = db()->prepare(BUDGET_SELECT . ' WHERE b.user_id = ? AND b.month_year = ? ORDER BY c.name');
            $s->execute([$uid, month_value($month)]);
        } else {
            $s = db()->prepare(BUDGET_SELECT . ' WHERE b.user_id = ? ORDER BY b.month_year DESC, c.name');
            $s->execute([$uid]);
        }
        json_out(array_map('budget_shape', $s->fetchAll()));

    case 'POST':
        [$cat, $limit, $ym] = budget_input($uid, null);
        db()->prepare('INSERT INTO monthly_budgets (user_id, category_id, budget_limit, month_year) VALUES (?, ?, ?, ?)')
            ->execute([$uid, $cat, $limit, $ym]);
        json_out(find_my_budget((int)db()->lastInsertId(), $uid), 201);

    case 'PUT':
        if (!$id) json_out(['error' => 'Missing id'], 400);
        if (!find_my_budget($id, $uid)) json_out(['error' => 'Budget not found'], 404);
        [$cat, $limit, $ym] = budget_input($uid, $id);
        db()->prepare('UPDATE monthly_budgets SET category_id = ?, budget_limit = ?, month_year = ? WHERE id = ? AND user_id = ?')
            ->execute([$cat, $limit, $ym, $id, $uid]);
        json_out(find_my_budget($id, $uid));

    case 'DELETE':
        if (!$id) json_out(['error' => 'Missing id'], 400);
        $s = db()->prepare('DELETE FROM monthly_budgets WHERE id = ? AND user_id = ?');
        $s->execute([$id, $uid]);
        if ($s->rowCount() === 0) json_out(['error' => 'Budget not found'], 404);
        json_out(['ok' => true]);

    default:
        json_out(['error' => 'Method not allowed'], 405);
}
