# Secure Chat: Milestone 3 Starter Code (Web)

KH4021SCN Introduction to Programming. Upgrade of the Stage 2 starter to a full
secure web app: PostgreSQL database, hashed passwords, login sessions,
Role-Based Access Control (RBAC) and a one-time key per chat session.

Read the PDF instructions for the full explanation. Short version:

## Run it

You need Node.js 18 or newer and PostgreSQL with pgAdmin 4.

1. `npm install`
2. Copy `.env.example` to `.env` and fill in every value.
3. In pgAdmin: create the `secure_chat` database, run **your** `backend/db/schema.sql`, then **your** `backend/db/seed.sql`.
4. `npm start` and open http://localhost:3000
5. `npm test` runs the unit tests.

Optional HTTPS: see `certs/README.txt`.

## Groups

**Given** (read and understand, do not rewrite): `server.js`, `db/db.js`,
`routes/messages.js` (GET and POST), `middleware/auth.js` (`requireLogin`),
`routes/auth.js` (logout, me), `utils/errors.js`, `frontend/js/chat.js`,
`tests/crypto.test.js`, `docs/INTEGRATION.md`.

**Complete** (finish and style): `chat.html`, `admin.html`, `css/style.css`.

**TODO** (write the code): `db/schema.sql`, `db/seed.sql`, `models/*.js`,
`utils/crypto.js`, `hasPermission` and `requirePermission`, signup and login
with bcrypt, `DELETE /api/messages/:id`, `routes/admin.js`, `js/admin.js`,
integration with your socket engine, and your unit tests.

Search the project for `TODO` to find every task. Until a TODO function is
written, the endpoints that use it answer **501 Not Implemented**.

## Bring your Stage 2 code

Copy your finished versions of `utils/passwordStrength.js`, `js/login.js`,
`js/signup.js`, your HTML/CSS design, and your password-strength endpoint into
this project, then upgrade them as described in the comments.
