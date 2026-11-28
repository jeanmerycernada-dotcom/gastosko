<?php
// /api/users.php               (ADMIN ONLY: a user gets 403)   <- "oversee user accounts"
//   GET   [?q=]                    -> every account: name, email, role, status, last login. NO financial data at all
//   POST  {name, email, password, role}  -> create an account (role: user or admin)
//   PUT   ?id= {status}            -> "active" or "disabled" (a disabled account cannot log in)
//   DELETE ?id=                    -> remove a user account that has no records yet (otherwise disable it)
require __DIR__ . '/_rules.php';

$admin = require_role('admin');
$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : null;

function user_shape(array $r): array {
    $r['id'] = (int)$r['id'];
    return $r;
}

switch ($method) {
    case 'GET':
        $q = query_str('q');
        if ($q !== '') {
            $like = '%' . addcslashes($q, '%_\\') . '%';
            $s = db()->prepare('SELECT id, name, email, role, status, created_at, last_login_at FROM users
                                WHERE name LIKE ? OR email LIKE ? ORDER BY role, name');
            $s->execute([$like, $like]);
        } else {
            $s = db()->query('SELECT id, name, email, role, status, created_at, last_login_at FROM users ORDER BY role, name');
        }
        json_out(array_map('user_shape', $s->fetchAll()));

    case 'POST':
        $in = json_in();
        [$name, $email, $pw] = new_user_input($in);
        $role = $in['role'] ?? 'user';
        if (!in_array($role, ['user', 'admin'], true)) json_out(['error' => 'role must be user or admin'], 422);
        $newId = create_user($name, $email, $pw, $role);
        json_out(['id' => $newId, 'name' => $name, 'email' => $email, 'role' => $role, 'status' => 'active'], 201);

    case 'PUT':
        if (!$id) json_out(['error' => 'Missing id'], 400);
        $status = json_in()['status'] ?? '';
        if (!in_array($status, ['active', 'disabled'], true)) json_out(['error' => 'status must be active or disabled'], 422);
        if ($id === $admin['id']) json_out(['error' => 'You cannot change your own account'], 409);      // Rule 9
        $s = db()->prepare('UPDATE users SET status = ? WHERE id = ?');
        $s->execute([$status, $id]);
        $exists = db()->prepare('SELECT COUNT(*) FROM users WHERE id = ?');       // rowCount() is 0 when nothing changed, so ask directly
        $exists->execute([$id]);
        if ((int)$exists->fetchColumn() === 0) json_out(['error' => 'User not found'], 404);
        json_out(['ok' => true]);

    case 'DELETE':
        if (!$id) json_out(['error' => 'Missing id'], 400);
        if ($id === $admin['id']) json_out(['error' => 'You cannot delete your own account'], 409);       // Rule 9
        $s = db()->prepare('SELECT role FROM users WHERE id = ?');
        $s->execute([$id]);
        $target = $s->fetch();
        if (!$target) json_out(['error' => 'User not found'], 404);
        if ($target['role'] === 'admin') json_out(['error' => 'Admin accounts cannot be deleted here'], 409);
        // only a yes/no is checked: the admin never reads anyone's rows
        $r = db()->prepare('SELECT (SELECT COUNT(*) FROM transactions WHERE user_id = ?)
                                 + (SELECT COUNT(*) FROM monthly_budgets WHERE user_id = ?)
                                 + (SELECT COUNT(*) FROM categories WHERE created_by = ?)');
        $r->execute([$id, $id, $id]);
        if ((int)$r->fetchColumn() > 0) json_out(['error' => 'This user already has records. Disable the account instead.'], 409);
        db()->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
        json_out(['ok' => true]);

    default:
        json_out(['error' => 'Method not allowed'], 405);
}
