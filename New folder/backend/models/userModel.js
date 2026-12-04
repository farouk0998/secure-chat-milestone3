/*
 * models/userModel.js
 * ------------------------------------------------------------
 * YOUR WORK: every SQL query about users, roles and permissions.
 *
 * What is a "model"? A file that contains ONLY the database code for one
 * part of the app. Routes call these functions and never write SQL
 * themselves. This keeps the code organised and easier to test.
 *
 * Rules for every function:
 *   - Use db.query(sql, [values]) with $1, $2 ... placeholders.
 *   - Use async/await.
 *   - Return plain JavaScript values (objects, arrays, booleans).
 *   - Table and column names are YOURS (from your schema.sql), but the
 *     objects you RETURN must have the property names described below,
 *     because the given routes use them. Use "AS" in SQL to rename columns:
 *         SELECT u.user_id AS id, r.role_name AS role ...
 *
 * When you implement a function, delete its notImplemented(...) line.
 */

const db = require("../db/db");
const { notImplemented } = require("../utils/errors");

async function findUserByUsername(username) {
  const result = await db.query(
    `SELECT u.id, u.username, u.password_hash AS "passwordHash", r.name AS role
     FROM users AS u
     JOIN roles AS r ON r.id = u.role_id
     WHERE u.username = $1`,
    [username]
  );

  return result.rows[0] ?? null;
}

/*
 * TODO: createUser(username, passwordHash)
 *   Insert a new user with the role 'user' and return { id, username, role }.
 *   Hint: INSERT ... VALUES ($1, $2, (SELECT id FROM roles WHERE name = 'user'))
 *         RETURNING ...
 *   The argument is the HASH from bcrypt, never the plain password.
 */
async function createUser(username, passwordHash) {
  const result = await db.query(
    `INSERT INTO users (username, password_hash, role_id)
     VALUES ($1, $2, (SELECT id FROM roles WHERE name = 'user'))
     RETURNING id, username, 'user' AS role`,
    [username, passwordHash]
  );

  return result.rows[0];
}

/*
 * TODO: getUserPermissions(userId)
 *   Return an array of permission names for this user, for example
 *     ["read_messages", "send_message"]
 *   Hint: JOIN users -> roles -> role_permissions -> permissions.
 *   Used by: requirePermission (RBAC) and GET /api/auth/me.
 */
async function getUserPermissions(userId) {
  const result = await db.query(
    `SELECT p.name
     FROM users AS u
     JOIN role_permissions AS rp ON rp.role_id = u.role_id
     JOIN permissions AS p ON p.id = rp.permission_id
     WHERE u.id = $1
     ORDER BY p.name`,
    [userId]
  );

  return result.rows.map((row) => row.name);
}

/*
 * TODO: listUsers()
 *   Return [{ id, username, role, createdAt }, ...] ordered by username.
 *   NEVER return the password hash.
 *   Used by: GET /api/admin/users
 */
async function listUsers() {
  const result = await db.query(
    `SELECT u.id, u.username, r.name AS role, u.created_at AS "createdAt"
     FROM users AS u
     JOIN roles AS r ON r.id = u.role_id
     ORDER BY u.username`,
    []
  );

  return result.rows;
}
/*
 * TODO: updateUserRole(userId, roleName)
 *   Change the user's role. Return the updated { id, username, role },
 *   or null if the user or the role does not exist.
 *   Used by: PATCH /api/admin/users/:id/role
 */
async function updateUserRole(userId, roleName) {
  const result = await db.query(
    `UPDATE users AS u
     SET role_id = r.id
     FROM roles AS r
     WHERE u.id = $1 AND r.name = $2
     RETURNING u.id, u.username, r.name AS role`,
    [userId, roleName]
  );

  return result.rows[0] ?? null;
}

module.exports = {
  findUserByUsername,
  createUser,
  getUserPermissions,
  listUsers,
  updateUserRole
};