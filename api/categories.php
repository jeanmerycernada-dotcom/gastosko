<?php
// /api/categories.php          (users AND admin; what each can see and change is decided here)
//   GET            -> user: the default categories + their own.   admin: the default categories only
//   GET    ?id=    -> one category
//   POST   {name}  -> user: creates a PRIVATE category.           admin: creates a DEFAULT category
//   PUT    ?id= {name}  -> user: rename their own.                admin: rename a default one
//   DELETE ?id=    -> same ownership as PUT, and only if no transaction or budget uses it
require __DIR__ . '/_rules.php';

$user = require_login();
$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : null;
$isAdmin = $user['role'] === 'admin';

const CAT_SELECT = "SELECT c.id, c.name, c.created_by, c.created_at, (u.role = 'admin') AS is_default
                    FROM categories c JOIN users u ON u.id = c.created_by";

function cat_shape(array $r, int $myId): array {
    return ['id' => (int)$r['id'], 'name' => $r['name'], 'is_default' => (bool)(int)$r['is_default'],
            'is_mine' => (int)$r['created_by'] === $myId, 'created_at' => $r['created_at']];
}

// Rules 1, 2, 8: which categories may this person change?
//   user  -> only their own (a default one is 403, someone else's is 404)
//   admin -> only default ones (a user's private category is 404: admins never see those)
function editable_category(int $id, array $user): array {
    $c = find_category($id);
    if (!$c) json_out(['error' => 'Category not found'], 404);
    if ($user['role'] === 'admin') {
        if (!$c['is_default']) json_out(['error' => 'Category not found'], 404);
    } else {
        if ($c['is_default']) json_out(['error' => 'Default categories can only be changed by the admin'], 403);
        if ($c['created_by'] !== $user['id']) json_out(['error' => 'Category not found'], 404);
    }
    return $c;
}

// Rule 8: no two categories with the same name in the same place
function name_taken(string $name, array $user, ?int $exceptId): bool {
    if ($user['role'] === 'admin') {            // admin: clash with another default category
        $sql = "SELECT COUNT(*) FROM categories c JOIN users u ON u.id = c.created_by WHERE c.name = ? AND u.role = 'admin'";
        $p = [$name];
    } else {                                    // user: clash with a default category or one of their own
        $sql = "SELECT COUNT(*) FROM categories c JOIN users u ON u.id = c.created_by
                WHERE c.name = ? AND (u.role = 'admin' OR c.created_by = ?)";
        $p = [$name, $user['id']];
    }
    if ($exceptId) { $sql .= ' AND c.id <> ?'; $p[] = $exceptId; }
    $s = db()->prepare($sql);
    $s->execute($p);
    return (int)$s->fetchColumn() > 0;
}

switch ($method) {
    case 'GET':
        if ($isAdmin) {
            $s = db()->prepare(CAT_SELECT . " WHERE u.role = 'admin' ORDER BY c.name");
            $s->execute();
        } else {
            $s = db()->prepare(CAT_SELECT . " WHERE u.role = 'admin' OR c.created_by = ? ORDER BY (u.role = 'admin') DESC, c.name");
            $s->execute([$user['id']]);
        }
        $rows = array_map(fn($r) => cat_shape($r, $user['id']), $s->fetchAll());
        if ($id) {
            foreach ($rows as $r) if ($r['id'] === $id) json_out($r);
            json_out(['error' => 'Category not found'], 404);
        }
        json_out($rows);

    case 'POST':
        $name = field(json_in(), 'name', 50);
        if (name_taken($name, $user, null)) json_out(['error' => "A category named \"$name\" already exists"], 409);
        // created_by is the logged-in person: that is what makes an admin's category "default"
        db()->prepare('INSERT INTO categories (name, created_by) VALUES (?, ?)')->execute([$name, $user['id']]);
        json_out(['id' => (int)db()->lastInsertId(), 'name' => $name, 'is_default' => $isAdmin, 'is_mine' => true], 201);

    case 'PUT':
        if (!$id) json_out(['error' => 'Missing id'], 400);
        editable_category($id, $user);
        $name = field(json_in(), 'name', 50);
        if (name_taken($name, $user, $id)) json_out(['error' => "A category named \"$name\" already exists"], 409);
        db()->prepare('UPDATE categories SET name = ? WHERE id = ?')->execute([$name, $id]);
        json_out(['ok' => true]);

    case 'DELETE':
        if (!$id) json_out(['error' => 'Missing id'], 400);
        editable_category($id, $user);
        $s = db()->prepare('SELECT (SELECT COUNT(*) FROM transactions WHERE category_id = ?)
                                 + (SELECT COUNT(*) FROM monthly_budgets WHERE category_id = ?)');
        $s->execute([$id, $id]);
        if ((int)$s->fetchColumn() > 0) json_out(['error' => 'This category is used by transactions or budgets, so it cannot be deleted'], 409);
        db()->prepare('DELETE FROM categories WHERE id = ?')->execute([$id]);
        json_out(['ok' => true]);

    default:
        json_out(['error' => 'Method not allowed'], 405);
}
