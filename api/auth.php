<?php
// /api/auth.php
//   POST ?action=register {name, email, password} -> create an account (the role is ALWAYS 'user')
//   POST ?action=login    {email, password}       -> the user
//   POST ?action=logout                           -> ok
//   GET  ?action=me                               -> the user, or 401
require __DIR__ . '/_rules.php';

$action = $_GET['action'] ?? '';

if ($action === 'me') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(['error' => 'Method not allowed'], 405);
    json_out(['user' => require_login()]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['error' => 'Method not allowed'], 405);

if ($action === 'logout') {
    $_SESSION = [];
    session_destroy();
    json_out(['ok' => true]);
}

if ($action === 'register') {
    [$name, $email, $pw] = new_user_input(json_in());
    $id = create_user($name, $email, $pw, 'user');      // Rule 9: anyone who signs up is a 'user', whatever they send
    json_out(['id' => $id, 'name' => $name, 'email' => $email, 'role' => 'user'], 201);
}

if ($action === 'login') {
    // slow down password guessing: after 5 wrong tries, wait 60 seconds
    $tries = (int)($_SESSION['login_fails'] ?? 0);
    if ($tries >= 5 && time() - (int)($_SESSION['login_last'] ?? 0) < 60) {
        json_out(['error' => 'Too many wrong tries. Wait a minute and try again.'], 429);
    }
    $in = json_in();
    $email = strtolower(field($in, 'email', 100));
    $pw = is_string($in['password'] ?? null) ? $in['password'] : '';

    $stmt = db()->prepare('SELECT id, name, email, role, status, password_hash FROM users WHERE email = ?');
    $stmt->execute([$email]);
    $u = $stmt->fetch();
    if (!$u || !password_verify($pw, $u['password_hash'])) {
        $_SESSION['login_fails'] = $tries + 1;
        $_SESSION['login_last'] = time();
        json_out(['error' => 'Wrong email or password'], 401);
    }
    if ($u['status'] !== 'active') {                    // Rule 9: a disabled account cannot log in
        json_out(['error' => 'This account is disabled. Please contact the admin.'], 403);
    }
    session_regenerate_id(true);                         // new session id after login
    db()->prepare('UPDATE users SET last_login_at = NOW() WHERE id = ?')->execute([$u['id']]);
    $_SESSION = ['uid' => (int)$u['id']];
    unset($u['password_hash']);
    $u['id'] = (int)$u['id'];
    json_out(['user' => $u]);
}

json_out(['error' => 'Unknown action'], 400);
