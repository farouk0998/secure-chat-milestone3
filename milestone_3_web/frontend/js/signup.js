/*
 * signup.js
 * ------------------------------------------------------------
 * MILESTONE 3: copy your finished Stage 2 version of this file here.
 *   Signup now answers 409 if the username is already taken: show that error.
 *
 * YOUR WORK:
 *
 * PART A: Frontend password strength checker (live, while typing)
 *   1. Listen for the "input" event on #password.
 *   2. Check the password against your rules (length, upper, lower,
 *      digit, special character ...).
 *   3. Update the meter:
 *        - strengthFill.style.width = percent + "%";
 *        - strengthMeter.className = "strength-meter weak";   (or medium / strong)
 *        - strengthText.textContent = "Strength: Weak";
 *        - fill #strength-feedback with one <li> per missing rule
 *          (create elements with document.createElement and set textContent).
 *   Use the SAME rules as backend/utils/passwordStrength.js so both sides agree.
 *
 * PART B: Submit the form
 *   1. On "submit": preventDefault(), read the values.
 *   2. Check password === confirm password.
 *   3. (Optional but good) ask the backend for the strength first:
 *        POST /api/auth/password-strength   body: { password }
 *   4. Send POST /api/auth/signup with { username, password }.
 *   5. On success: show a success message, then redirect to index.html.
 *      On failure: show data.error.
 *
 * Why check the password on BOTH sides?
 *   - Frontend check: fast feedback for the user (better UX).
 *   - Backend check: real security, because anyone can skip the browser
 *     and send requests directly (Postman, curl, a script ...).
 */

const signupForm = document.getElementById("signup-form");
const passwordInput = document.getElementById("password");
const confirmInput = document.getElementById("confirm-password");
const strengthMeter = document.getElementById("strength-meter");
const strengthFill = document.getElementById("strength-bar-fill");
const strengthText = document.getElementById("strength-text");
const strengthFeedback = document.getElementById("strength-feedback");
const formMessage = document.getElementById("form-message");

function showMessage(text, type) {
  formMessage.textContent = text;
  formMessage.className = "form-message " + type;
}

// PART A
passwordInput.addEventListener("input", () => {
  const password = passwordInput.value;

  // TODO: check the rules and update the meter
});

// PART B
signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  // TODO: implement Part B
  showMessage("Signup is not implemented yet", "error");
});
