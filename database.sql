-- GastosKo database.sql: tables + sample data
-- (no CREATE DATABASE / USE lines: the server picks the database; safe to import again and again)
--
-- DEMO LOGINS (passwords are stored as bcrypt hashes made with PHP's password_hash):
--   admin@gastosko.test   / admin@123     (admin)
--   maria@gastosko.test   / user@123      (user: has the sample data used in the Postman tests)
--   juan@gastosko.test    / user@123      (user: another person's data, to test "cannot see other users' records")
--   ana@gastosko.test     / user@123      (user)
--   pedro@gastosko.test   / user@123      (user, but DISABLED: must be refused at login)
--
-- The sample dates are always in the CURRENT month (and the month before), so the
-- "spent vs budget" key feature has data no matter when you import this file.

DROP TABLE IF EXISTS transactions;
DROP TABLE IF EXISTS monthly_budgets;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('user','admin') NOT NULL DEFAULT 'user',
  status        ENUM('active','disabled') NOT NULL DEFAULT 'active',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- A category created by an admin is a DEFAULT category (everyone can use it).
-- A category created by a user is PRIVATE to that user.
CREATE TABLE categories (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(50) NOT NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_category_owner_name (created_by, name),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE transactions (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  user_id          INT NOT NULL,
  category_id      INT NOT NULL,
  type             ENUM('income','expense') NOT NULL DEFAULT 'expense',
  amount           DECIMAL(12,2) NOT NULL CHECK (amount > 0),
  transaction_date DATE NOT NULL,
  notes            VARCHAR(255) NULL,
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id)     REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id),
  INDEX idx_tx_user_date (user_id, transaction_date),
  INDEX idx_tx_user_category (user_id, category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- month_year is text like '2026-11'. One budget per user + category + month.
CREATE TABLE monthly_budgets (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NOT NULL,
  category_id  INT NOT NULL,
  budget_limit DECIMAL(12,2) NOT NULL CHECK (budget_limit > 0),
  month_year   CHAR(7) NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_budget_user_category_month (user_id, category_id, month_year),
  FOREIGN KEY (user_id)     REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------- sample data
-- ids: 1 admin, 2 Maria, 3 Juan, 4 Ana, 5 Pedro (disabled)
INSERT INTO users (name, email, password_hash, role, status) VALUES
  ('GastosKo Admin', 'admin@gastosko.test', '$2y$10$eG0EjVxk5AYzmAcSuhdg6OU1jmRPm5diwHaERIg9E3c4sd6.7kaPu', 'admin', 'active'),
  ('Maria Santos',   'maria@gastosko.test', '$2y$10$TEJnIfTlYI75XXNVRVzoXO8vNL3q7NBpYJAXzT83B6Hco0hK4o5BO', 'user',  'active'),
  ('Juan Dela Cruz', 'juan@gastosko.test',  '$2y$10$TEJnIfTlYI75XXNVRVzoXO8vNL3q7NBpYJAXzT83B6Hco0hK4o5BO', 'user',  'active'),
  ('Ana Reyes',      'ana@gastosko.test',   '$2y$10$TEJnIfTlYI75XXNVRVzoXO8vNL3q7NBpYJAXzT83B6Hco0hK4o5BO', 'user',  'active'),
  ('Pedro Disabled', 'pedro@gastosko.test', '$2y$10$TEJnIfTlYI75XXNVRVzoXO8vNL3q7NBpYJAXzT83B6Hco0hK4o5BO', 'user',  'disabled');

-- ids 1-7 are DEFAULT categories (made by the admin); 8 is Maria's own; 9 is Juan's own
INSERT INTO categories (name, created_by) VALUES
  ('Food & Dining', 1), ('Transport', 1), ('Bills & Utilities', 1), ('Entertainment', 1),
  ('Health', 1), ('Salary', 1), ('Allowance', 1),
  ('Coffee', 2),
  ('Gym', 3);

-- Current month. PASS = under budget / exactly at the limit. FAIL = over budget.
--   Maria  Food          1450.00 of 3000.00   -> PASS (under)
--   Maria  Transport      650.00 of  500.00   -> FAIL (over budget: highlighted)
--   Maria  Entertainment  800.00 of  800.00   -> PASS (equal to the limit is NOT over)
--   Juan   Food          1000.00 of 2000.00   -> PASS
--   Ana    Food          1800.00 of 1500.00   -> FAIL (over budget)
INSERT INTO monthly_budgets (user_id, category_id, budget_limit, month_year) VALUES
  (2, 1, 3000.00, DATE_FORMAT(CURDATE(), '%Y-%m')),
  (2, 2,  500.00, DATE_FORMAT(CURDATE(), '%Y-%m')),
  (2, 4,  800.00, DATE_FORMAT(CURDATE(), '%Y-%m')),
  (3, 1, 2000.00, DATE_FORMAT(CURDATE(), '%Y-%m')),
  (4, 1, 1500.00, DATE_FORMAT(CURDATE(), '%Y-%m')),
  (2, 1, 2500.00, DATE_FORMAT(CURDATE() - INTERVAL 1 MONTH, '%Y-%m'));

-- ids 1-24 Maria (24 rows = 2 pages), 25-27 Juan, 28-29 Ana
INSERT INTO transactions (user_id, category_id, type, amount, transaction_date, notes) VALUES
  (2, 6, 'income', 18000.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 0 DAY), 'Monthly salary'),
  (2, 7, 'income', 2000.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 1 DAY), 'Allowance'),
  (2, 1, 'expense', 120.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 1 DAY), 'Breakfast'),
  (2, 1, 'expense', 250.50, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 3 DAY), 'Groceries'),
  (2, 1, 'expense', 85.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 4 DAY), 'Lunch'),
  (2, 1, 'expense', 340.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 7 DAY), 'Groceries'),
  (2, 1, 'expense', 410.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 10 DAY), 'Dinner with family'),
  (2, 1, 'expense', 244.50, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 12 DAY), 'Weekly market'),
  (2, 2, 'expense', 150.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 2 DAY), 'Jeepney fare'),
  (2, 2, 'expense', 200.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 5 DAY), 'Tricycle and jeepney'),
  (2, 2, 'expense', 180.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 9 DAY), 'Bus to the city'),
  (2, 2, 'expense', 120.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 13 DAY), 'Jeepney fare'),
  (2, 4, 'expense', 500.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 6 DAY), 'Movie night'),
  (2, 4, 'expense', 300.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 11 DAY), 'Streaming subscription'),
  (2, 3, 'expense', 1200.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 8 DAY), 'Electricity bill'),
  (2, 8, 'expense', 95.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 3 DAY), 'Iced coffee'),
  (2, 8, 'expense', 110.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 9 DAY), 'Coffee with friends'),
  (2, 1, 'expense', 300.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') - INTERVAL 2 DAY), 'Groceries'),
  (2, 1, 'expense', 280.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') - INTERVAL 4 DAY), 'Groceries'),
  (2, 1, 'expense', 150.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') - INTERVAL 6 DAY), 'Lunch'),
  (2, 1, 'expense', 410.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') - INTERVAL 8 DAY), 'Dinner'),
  (2, 1, 'expense', 90.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') - INTERVAL 10 DAY), 'Snacks'),
  (2, 2, 'expense', 100.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') - INTERVAL 5 DAY), 'Jeepney fare'),
  (2, 2, 'expense', 90.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') - INTERVAL 12 DAY), 'Jeepney fare'),
  (3, 6, 'income', 15000.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 0 DAY), 'Monthly salary'),
  (3, 1, 'expense', 1000.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 2 DAY), 'Groceries'),
  (3, 9, 'expense', 800.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 3 DAY), 'Gym membership'),
  (4, 7, 'income', 3000.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 0 DAY), 'Allowance'),
  (4, 1, 'expense', 1800.00, DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01') + INTERVAL 4 DAY), 'Treats for the org party');
