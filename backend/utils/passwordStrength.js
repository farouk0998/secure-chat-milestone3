/*
 * utils/passwordStrength.js
 * ------------------------------------------------------------
 * YOUR WORK: the BACKEND password strength checker.
 *
 * MILESTONE 3: copy your finished Stage 2 version of this file here.
 *
 * The frontend has its own checker (frontend/js/signup.js) to give instant
 * feedback while typing. This one is the one that really matters, because
 * the backend cannot trust anything the browser sends.
 *
 * Ideas for rules (decide your own and explain them in your report):
 *   - minimum length (e.g. 8 or more)
 *   - at least one lowercase letter, one uppercase letter, one digit
 *   - at least one special character  (!@#$%^&* ...)
 *   - not equal to / not containing the username
 *   - not in a small list of very common passwords ("123456", "password", ...)
 *
 * Suggested return value:
 *   {
 *     score: 0..5,                          // number of rules passed
 *     strength: "weak" | "medium" | "strong",
 *     feedback: ["Add a digit", ...]        // what the user should fix
 *   }
 *
 * Remember the coursework asks you to TEST this function: write unit tests
 * for weak, medium and strong passwords and for edge cases (empty string,
 * very long string, only spaces ...).
 */

function checkPasswordStrength(password) {
  const value = typeof password === "string" ? password : "";
  const feedback = [];

  if (value.length < 8) feedback.push("Use at least 8 characters");
  if (!/[a-z]/.test(value)) feedback.push("Add a lowercase letter");
  if (!/[A-Z]/.test(value)) feedback.push("Add an uppercase letter");
  if (!/[0-9]/.test(value)) feedback.push("Add a digit");
  if (!/[^a-zA-Z0-9\s]/.test(value)) feedback.push("Add a special character");

  const score = 5 - feedback.length;
  let strength = "weak";
  if (score === 5) strength = "strong";
  else if (score >= 3 && value.length >= 8) strength = "medium";

  return { score, strength, feedback };
}

module.exports = { checkPasswordStrength };
