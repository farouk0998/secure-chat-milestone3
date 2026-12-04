/*
 * tests/passwordStrength.test.js
 * ------------------------------------------------------------
 * YOUR WORK: unit tests for your checkPasswordStrength function.
 * Follow the style of tests/crypto.test.js.
 *
 * Ideas (one test each):
 *   - a weak password ("abc") is "weak"
 *   - a medium password is "medium"
 *   - a strong password ("Str0ng!Pass#2026") is "strong"
 *   - feedback lists what is missing
 *   - empty string, only spaces, very long text do not crash
 */

const test = require("node:test");
const assert = require("node:assert/strict");

const { checkPasswordStrength } = require("../backend/utils/passwordStrength");

// TODO: write your tests here, for example:
// test("a short password is weak", () => {
//   assert.equal(checkPasswordStrength("abc").strength, "weak");
// });
