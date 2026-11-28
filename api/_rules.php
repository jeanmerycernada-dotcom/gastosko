<?php
// The rules that make GastosKo work (the numbered Rules in README.md), kept in ONE place.
// Every endpoint loads this file:   require __DIR__ . '/_rules.php';
require_once __DIR__ . '/_auth.php';

date_default_timezone_set('Asia/Manila');

const BLOCK_OVER_BUDGET   = false;   // false: an expense that goes over budget is saved but flagged.  true: refuse it with 409
const NEAR_BUDGET_PERCENT = 80;      // 80% or more of the limit (but not over) shows the "near the limit" warning

// ---------- Rule 4: the shape of money, dates and months ----------

// "1450.50" or 1450.5 -> "1450.50". More than 0, at most 2 decimals, at most 10 digits before the point.
function money_field(array $in, string $name): string {
    $raw = $in[$name] ?? '';
    if (is_int($raw) || is_float($raw)) $raw = (string)$raw;
    $v = is_string($raw) ? trim($raw) : '';
    if (!preg_match('/^\d{1,10}(\.\d{1,2})?$/', $v)) {
        json_out(['error' => "$name must be a positive number with at most 2 decimals"], 422);
    }
    if ((float)$v <= 0) json_out(['error' => "$name must be greater than 0"], 422);
    return $v;
}

// A real calendar date written as YYYY-MM-DD (so 2026-02-30 is refused), year 2000 or later.
function date_value(string $v, string $label): string {
    $d = DateTime::createFromFormat('!Y-m-d', $v);
    if (!$d || $d->format('Y-m-d') !== $v || $v < '2000-01-01') {
        json_out(['error' => "$label must be a real date like 2026-11-29 (year 2000 or later)"], 422);
    }
    return $v;
}
function date_field(array $in, string $name): string {
    $v = $in[$name] ?? '';
    return date_value(is_string($v) ? trim($v) : '', $name);
}

// A month written as YYYY-MM, like 2026-11.
function month_value(string $v, string $label = 'month'): string {
    if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $v)) {
        json_out(['error' => "$label must look like 2026-11 (YYYY-MM)"], 422);
    }
    return $v;
}

// '2026-11' -> ['2026-11-01', '2026-12-01']  (use as: date >= start AND date < end)
function month_range(string $ym): array {
    $start = $ym . '-01';
    $end = (new DateTime($start))->modify('+1 month')->format('Y-m-d');
    return [$start, $end];
}

// ---------- Rules 1, 2, 5: whose categories are whose ----------

// A category with is_default = true when an ADMIN created it. Returns null when it does not exist.
function find_category(int $id): ?array {
    $s = db()->prepare("SELECT c.id, c.name, c.created_by, (u.role = 'admin') AS is_default
                        FROM categories c JOIN users u ON u.id = c.created_by WHERE c.id = ?");
    $s->execute([$id]);
    $c = $s->fetch();
    if (!$c) return null;
    return ['id' => (int)$c['id'], 'name' => $c['name'], 'created_by' => (int)$c['created_by'],
            'is_default' => (bool)(int)$c['is_default']];
}

// The category, but only if this user may use it: a default category or one they made. Otherwise null.
function usable_category(int $id, int $userId): ?array {
    $c = find_category($id);
    if (!$c) return null;
    return ($c['is_default'] || $c['created_by'] === $userId) ? $c : null;
}

// ---------- Rule 7 (key feature): budget check done in PHP/SQL, never trusted from React ----------

// Would this expense leave its category over the monthly budget? Returns null when there is nothing to check
// (income, or no budget set for that category and month). $ignoreTx = the transaction being edited.
function budget_check(int $userId, int $categoryId, string $date, string $type, string $amount, ?int $ignoreTx = null): ?array {
    if ($type !== 'expense') return null;
    $ym = substr($date, 0, 7);

    $b = db()->prepare('SELECT budget_limit FROM monthly_budgets WHERE user_id = ? AND category_id = ? AND month_year = ?');
    $b->execute([$userId, $categoryId, $ym]);
    $limit = $b->fetchColumn();
    if ($limit === false) return null;

    [$start, $end] = month_range($ym);
    $sql = "SELECT COALESCE(SUM(amount), 0) FROM transactions
            WHERE user_id = ? AND category_id = ? AND type = 'expense'
              AND transaction_date >= ? AND transaction_date < ?";
    $p = [$userId, $categoryId, $start, $end];
    if ($ignoreTx) { $sql .= ' AND id <> ?'; $p[] = $ignoreTx; }
    $s = db()->prepare($sql);
    $s->execute($p);

    $afterCents = (int)round(((float)$s->fetchColumn() + (float)$amount) * 100);   // work in cents: no float rounding surprises
    $limitCents = (int)round((float)$limit * 100);
    return [
        'month_year'   => $ym,
        'budget_limit' => $limitCents / 100,
        'spent_after'  => $afterCents / 100,
        'remaining'    => ($limitCents - $afterCents) / 100,
        'over_budget'  => $afterCents > $limitCents,        // exactly at the limit is NOT over
    ];
}

// ---------- Rule 9: accounts ----------

// Checks name, email and password for a new account and returns [name, email, password].
function new_user_input(array $in): array {
    $name = field($in, 'name', 100);
    $email = strtolower(field($in, 'email', 100));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) json_out(['error' => 'email must be a valid email address'], 422);
    $pw = is_string($in['password'] ?? null) ? $in['password'] : '';
    if (strlen($pw) < 8 || strlen($pw) > 72) json_out(['error' => 'password must be 8 to 72 characters'], 422);
    return [$name, $email, $pw];
}

// Inserts the account (password stored as a bcrypt hash) and returns its id. 409 if the email is taken.
function create_user(string $name, string $email, string $password, string $role): int {
    $dupe = db()->prepare('SELECT COUNT(*) FROM users WHERE email = ?');
    $dupe->execute([$email]);
    if ((int)$dupe->fetchColumn() > 0) json_out(['error' => 'That email is already registered'], 409);
    db()->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
        ->execute([$name, $email, password_hash($password, PASSWORD_DEFAULT), $role]);
    return (int)db()->lastInsertId();
}
