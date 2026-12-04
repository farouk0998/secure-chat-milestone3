/*
 * routes/admin.js
 * ------------------------------------------------------------
 * YOUR WORK: admin endpoints. Only roles with the "manage_users" permission
 * can use them. router.use(...) below protects EVERY route in this file, so
 * you do not need to repeat the middleware on each one.
 *
 *   GET   /api/admin/users              list all users
 *   PATCH /api/admin/users/:id/role     change a user's role
 */

const express = require("express");
const router = express.Router();

const { requireLogin, requirePermission } = require("../middleware/auth");
const userModel = require("../models/userModel");

const ROLES = ["user", "moderator", "admin"];

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

router.use(requireLogin, requirePermission("manage_users"));

/*
 * TODO: GET /api/admin/users
 *   200 -> { users: await userModel.listUsers() }
 */
router.get("/users", wrap(async (req, res) => {
  const users = await userModel.listUsers();
  return res.status(200).json({ users });
}));

/*
 * TODO: PATCH /api/admin/users/:id/role     body: { "role": "moderator" }
 *   1. id must be a positive whole number             -> else 400
 *   2. role must be one of ROLES                       -> else 400
 *   3. An admin must NOT change their OWN role
 *      (req.session.user.id === id)                    -> 400
 *      Otherwise the last admin could lock everyone out.
 *   4. const user = await userModel.updateUserRole(id, role);
 *      null                                            -> 404
 *   5. 200 -> { user }
 */
router.patch("/users/:id/role", wrap(async (req, res) => {
  const id = Number(req.params.id);
  const role = req.body?.role;

  if (!/^\d+$/.test(req.params.id) || id < 1 || id > 2147483647) {
    return res.status(400).json({ error: "invalid user id" });
  }

  if (!ROLES.includes(role)) {
    return res.status(400).json({ error: "invalid role" });
  }

  if (id === req.session.user.id) {
    return res.status(400).json({ error: "you cannot change your own role" });
  }

  const user = await userModel.updateUserRole(id, role);
  if (!user) {
    return res.status(404).json({ error: "user not found" });
  }

  return res.status(200).json({ user });
}));

module.exports = router;
