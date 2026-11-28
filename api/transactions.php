<?php
// /api/transactions.php        (USERS ONLY: an admin gets 403, so admins can never read transaction rows)
//   GET   [?q=&type=&category_id=&month=YYYY-MM&from=&to=&page=&per_page=]
//                       -> {data, page, per_page, total, total_pages, totals}   (20 per page)
//   GET   ?id=          -> one of MY transactions
//   POST  {category_id, type, amount, transaction_date, notes}  -> create (+ the budget status, computed here)
//   PUT   ?id= {same fields}                                    -> update one of MY transactions
//   DELETE ?id=                                                 -> delete one of MY transactions
require __DIR__ . '/_rules.php';

$user = require_role('user');                 // Rule 3
$uid = $user['id'];                           // Rules 1 and 2: every query below is limited to THIS id, from the session,
$method = $_SERVER['REQUEST_METHOD'];         // never from anything the client sends
$id = isset($_GET['id']) ? (int)$_GET['id'] : null;

const TX_SELECT = "SELECT t.id, t.user_id, t.category_id, c.name AS category, t.type, t.amount,
                          t.transaction_date, t.notes, t.created_at
                   FROM transactions t JOIN categories c ON c.id = t.category_id";

function tx_shape(array $r): array {
    $r['id'] = (int)$r['id'];
    $r['user_id'] = (int)$r['user_id'];
    $r['category_id'] = (int)$r['category_id'];
    $r['amount'] = (float)$r['amount'];
    return $r;
}

function find_my_tx(int $id, int $uid): ?array {
    $s = db()->prepare(TX_SELECT . ' WHERE t.id = ? AND t.user_id = ?');
    $s->execute([$id, $uid]);
    $r = $s->fetch();
    return $r ? tx_shape($r) : null;
}

// Rules 4 and 5: checks the body and returns [category_id, type, amount, date, notes]
function tx_input(int $uid): array {
    $in = json_in();
    $catId = id_field($in, 'category_id');
    if ($catId < 1) json_out(['error' => 'category_id is required'], 422);
    $type = $in['type'] ?? '';
    if (!in_array($type, ['income', 'expense'], true)) json_out(['error' => 'type must be income or expense'], 422);
    $amount = money_field($in, 'amount');
    $date = date_field($in, 'transaction_date');
    $notes = field($in, 'notes', 255, false);
    // Rule 5: only a default category or one of MY OWN. Someone else's category is "not found".
    if (!usable_category($catId, $uid)) json_out(['error' => 'Category not found'], 404);
    return [$catId, $type, $amount, $date, $notes === '' ? null : $notes];
}

switch ($method) {
    case 'GET':
        if ($id) {
            $t = find_my_tx($id, $uid);
            if (!$t) json_out(['error' => 'Transaction not found'], 404);     // also what you get for someone else's id
            json_out($t);
        }
        $where = ['t.user_id = ?'];
        $p = [$uid];

        $q = query_str('q');                                    // search the note or the category name
        if ($q !== '') {
            $like = '%' . addcslashes($q, '%_\\') . '%';
            $where[] = '(t.notes LIKE ? OR c.name LIKE ?)';
            array_push($p, $like, $like);
        }
        $type = query_str('type');
        if ($type !== '') {
            if (!in_array($type, ['income', 'expense'], true)) json_out(['error' => 'type must be income or expense'], 422);
            $where[] = 't.type = ?';
            $p[] = $type;
        }
        $cat = (int)query_str('category_id');
        if ($cat > 0) { $where[] = 't.category_id = ?'; $p[] = $cat; }
        $month = query_str('month');
        if ($month !== '') {
            [$start, $end] = month_range(month_value($month));
            $where[] = 't.transaction_date >= ? AND t.transaction_date < ?';
            array_push($p, $start, $end);
        }
        $from = query_str('from');
        if ($from !== '') { $where[] = 't.transaction_date >= ?'; $p[] = date_value($from, 'from'); }
        $to = query_str('to');
        if ($to !== '') { $where[] = 't.transaction_date <= ?'; $p[] = date_value($to, 'to'); }
        $w = implode(' AND ', $where);

        $c = db()->prepare("SELECT COUNT(*) AS n,
                                   COALESCE(SUM(CASE WHEN t.type = 'income'  THEN t.amount END), 0) AS income,
                                   COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount END), 0) AS expense
                            FROM transactions t JOIN categories c ON c.id = t.category_id WHERE $w");
        $c->execute($p);
        $sum = $c->fetch();
        $total = (int)$sum['n'];

        $perPage = min(50, max(1, (int)query_str('per_page') ?: 20));
        $page = max(1, (int)query_str('page') ?: 1);
        $offset = ($page - 1) * $perPage;
        // $perPage and $offset are plain integers made above, so they are safe to write into LIMIT
        $s = db()->prepare(TX_SELECT . " WHERE $w ORDER BY t.transaction_date DESC, t.id DESC LIMIT $perPage OFFSET $offset");
        $s->execute($p);
        json_out([
            'data'        => array_map('tx_shape', $s->fetchAll()),
            'page'        => $page,
            'per_page'    => $perPage,
            'total'       => $total,
            'total_pages' => max(1, (int)ceil($total / $perPage)),
            'totals'      => ['income' => (float)$sum['income'], 'expense' => (float)$sum['expense']],
        ]);

    case 'POST':
        [$cat, $type, $amount, $date, $notes] = tx_input($uid);
        $budget = budget_check($uid, $cat, $date, $type, $amount);
        if ($budget && $budget['over_budget'] && BLOCK_OVER_BUDGET) {
            json_out(['error' => 'This expense would put the category over its monthly budget', 'budget' => $budget], 409);
        }
        db()->prepare('INSERT INTO transactions (user_id, category_id, type, amount, transaction_date, notes) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$uid, $cat, $type, $amount, $date, $notes]);      // $uid = the session user, never a value from the body
        $out = find_my_tx((int)db()->lastInsertId(), $uid);
        $out['budget'] = $budget;                                         // null, or {budget_limit, spent_after, remaining, over_budget}
        json_out($out, 201);

    case 'PUT':
        if (!$id) json_out(['error' => 'Missing id'], 400);
        if (!find_my_tx($id, $uid)) json_out(['error' => 'Transaction not found'], 404);
        [$cat, $type, $amount, $date, $notes] = tx_input($uid);
        $budget = budget_check($uid, $cat, $date, $type, $amount, $id);
        if ($budget && $budget['over_budget'] && BLOCK_OVER_BUDGET) {
            json_out(['error' => 'This change would put the category over its monthly budget', 'budget' => $budget], 409);
        }
        db()->prepare('UPDATE transactions SET category_id = ?, type = ?, amount = ?, transaction_date = ?, notes = ? WHERE id = ? AND user_id = ?')
            ->execute([$cat, $type, $amount, $date, $notes, $id, $uid]);
        $out = find_my_tx($id, $uid);
        $out['budget'] = $budget;
        json_out($out);

    case 'DELETE':
        if (!$id) json_out(['error' => 'Missing id'], 400);
        $s = db()->prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?');
        $s->execute([$id, $uid]);
        if ($s->rowCount() === 0) json_out(['error' => 'Transaction not found'], 404);
        json_out(['ok' => true]);

    default:
        json_out(['error' => 'Method not allowed'], 405);
}
