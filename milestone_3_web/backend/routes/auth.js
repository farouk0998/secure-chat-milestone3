/*
 * routes/auth.js
 * ------------------------------------------------------------
 * Signup, login, logout and "who am I".
 *
 *   POST /api/auth/password-strength   YOUR Stage 2 code (copy it here)
 *   POST /api/auth/signup              YOUR Stage 2 code, UPGRADED (TODO)
 *   POST /api/auth/login               YOUR Stage 2 code, UPGRADED (TODO)
 *   POST /api/auth/logout              GIVEN
 *   GET  /api/auth/me                  GIVEN
 *
 * Milestone 3 upgrades:
 *   - Users are read from and saved to the DATABASE (models/userModel.js).
 *   - Passwords are HASHED with bcrypt.
 *   - A successful login creates a LOGIN SESSION (a cookie), so the server
 *     knows who is sending each request.
 *
 * Words you need:
 *   - Hash: a one-way "fingerprint" of the password. You cannot turn it back
 *     into the password. At login you hash what the user typed and compare.
 *   - Salt: random data mixed into the password before hashing, so two users
 *     with the same password get different hashes. bcrypt adds it for you
 *     and stores it inside the hash.
 *   - Cost (salt rounds): how slow bcrypt is on purpose. Slow = hard to
 *     brute force. Use 12.
 */

const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");

const userModel = require("../models/userModel");
const chatSessionModel = require("../models/chatSessionModel");
const { requireLogin } = require("../middleware/auth");
const { checkPasswordStrength } = require("../utils/passwordStrength");

const BCRYPT_COST = 12;

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// TODO: POST /api/auth/password-strength  (copy your Stage 2 code)
router.post("/password-strength", (req, res) => {
  const { password } = req.body ?? {};

  if (typeof password !== "string") {
    return res.status(400).json({ error: "Password must be a string" });
  }

  const result = checkPasswordStrength(password);
  return res.json(result);
});

/*
 * TODO: POST /api/auth/signup     body: { username, password }
 *   Start from your Stage 2 code, then:
 *     1. Validate username and password (as in Stage 2).
 *     2. Reject weak passwords with checkPasswordStrength (400).
 *     3. If await userModel.findUserByUsername(username) returns a user -> 409 Conflict.
 *     4. Hash the password:
 *          const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
 *     5. const user = await userModel.createUser(username, passwordHash);
 *     6. 201 with { id, username, role }   (NEVER the hash or the password)
 */
router.post("/signup", wrap(async (req, res) => {
  const { username, password } = req.body ?? {};

  if (typeof username !== "string" || !username.trim() ||
      typeof password !== "string" || Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ error: "Invalid username or password" });
  }

  if (checkPasswordStrength(password).strength === "weak") {
    return res.status(400).json({ error: "Password is too weak" });
  }

  const name = username.trim();
  if (await userModel.findUserByUsername(name)) {
    return res.status(409).json({ error: "Username already taken" });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  try {
    const user = await userModel.createUser(name, passwordHash);
    return res.status(201).json(user);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "Username already taken" });
    }
    throw error;
  }
}));

/*
 * TODO: POST /api/auth/login      body: { username, password }
 *     1. Validate the input (400).
 *     2. const user = await userModel.findUserByUsername(username);
 *     3. Compare the password with the stored hash:
 *          const ok = user && await bcrypt.compare(password, user.passwordHash);
 *     4. If !ok -> 401 { error: "invalid username or password" }
 *        (same message for a wrong username AND a wrong password).
 *     5. Start a NEW session to stop "session fixation" attacks, then save
 *        the user in it. Copy this pattern:
 *
 *          req.session.regenerate((err) => {
 *            if (err) return next(err);
 *            const { id, username, role } = user;
 *            req.session.user = { id, username, role };
 *            res.status(200).json({ id, username, role });
 *          });
 *
 *        (Add "next" to the handler parameters: async (req, res, next) => ...)
 *   Your frontend login.js no longer needs localStorage: the browser keeps
 *   the session cookie automatically.
 */
router.post("/login", wrap(async (req, res, next) => {
  const { username, password } = req.body ?? {};

  if (typeof username !== "string" || !username.trim() ||
      typeof password !== "string" || !password ||
      Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ error: "Invalid username or password" });
  }

  const user = await userModel.findUserByUsername(username.trim());
  const matches = user && await bcrypt.compare(password, user.passwordHash);

  if (!matches) {
    return res.status(401).json({ error: "invalid username or password" });
  }

  req.session.regenerate((error) => {
    if (error) return next(error);

    const { id, username: savedUsername, role } = user;
    req.session.user = { id, username: savedUsername, role };
    return res.status(200).json(req.session.user);
  });
}));
/*
 * GIVEN: POST /api/auth/logout
 * Ends the chat session (its one-time key is never used again) and
 * destroys the login session.
 */
router.post("/logout", requireLogin, wrap(async (req, res) => {
  if (req.session.chatSessionId) {
    await chatSessionModel.endChatSession(req.session.chatSessionId);
  }
  req.session.destroy(() => {
    res.clearCookie("sid");
    res.status(200).json({ message: "logged out" });
  });
}));

/*
 * GIVEN: GET /api/auth/me
 * Tells the frontend who is logged in and what they are allowed to do, so
 * it can show or hide buttons. The SERVER still checks every request:
 * hiding a button is NOT security.
 * 200 -> { id, username, role, permissions: [...] }     401 -> not logged in
 */
router.get("/me", requireLogin, wrap(async (req, res) => {
  const user = req.session.user;
  const permissions = await userModel.getUserPermissions(user.id);
  res.status(200).json({ ...user, permissions });
}));

module.exports = router;
