<?php
// Login + roles, used by every endpoint:   require __DIR__ . '/_auth.php';   (or _rules.php, which loads this)
//   current_user()           -> the logged-in user (read fresh from the database), or null
//   require_login()          -> the logged-in user, or 401
//   require_role('admin')    -> the logged-in user with that role, or 403
// Roles are checked HERE on the server. Hiding a button in React is never enough.
require_once __DIR__ . '/db.php';

session_name('gastosko_sid');     // own cookie name, so other projects on localhost can't overwrite our login
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'path' => '/']);
session_start();

// The session only remembers WHO (the id). The role and status are re-read from the database on every
// request, so a disabled or deleted account is locked out immediately, even if it is still "logged in".
function current_user(): ?array {
    static $user = false;                       // false = not looked up yet
    if ($user !== false) return $user;
    $user = null;
    $uid = (int)($_SESSION['uid'] ?? 0);
    if ($uid > 0) {
        $s = db()->prepare('SELECT id, name, email, role, status FROM users WHERE id = ?');
        $s->execute([$uid]);
        $row = $s->fetch();
        if ($row && $row['status'] === 'active') {
            $row['id'] = (int)$row['id'];
            $user = $row;
        } else {
            $_SESSION = [];                     // account was disabled or deleted after login
        }
    }
    return $user;
}

function require_login(): array {
    $u = current_user();
    if (!$u) json_out(['error' => 'Please log in'], 401);
    return $u;
}

function require_role(string $role): array {
    $u = require_login();
    if ($u['role'] !== $role) json_out(['error' => 'Not allowed for your role'], 403);
    return $u;
}

// Reads a string field from the JSON body, trimmed and length-checked.
function field(array $in, string $name, int $max, bool $required = true): string {
    $v = $in[$name] ?? '';
    $v = is_scalar($v) ? trim((string)$v) : '';
    if ($required && $v === '') json_out(['error' => "$name is required"], 422);
    if (mb_strlen($v) > $max) json_out(['error' => "$name is too long (max $max)"], 422);
    return $v;
}

// Reads a whole-number id from the JSON body (0 when missing or not a number).
function id_field(array $in, string $name): int {
    $v = $in[$name] ?? null;
    if (is_int($v)) return $v > 0 ? $v : 0;
    if (is_string($v) && ctype_digit($v)) return (int)$v;
    return 0;
}

// Reads a text value from the URL (?q=...), or '' when missing.
function query_str(string $name): string {
    $v = $_GET[$name] ?? '';
    return is_string($v) ? trim($v) : '';
}
