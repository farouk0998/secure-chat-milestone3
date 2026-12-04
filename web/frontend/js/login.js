/*
 * login.js
 * ------------------------------------------------------------
 * YOUR WORK: make the login form talk to the backend.
 *
 * Steps:
 *   1. Listen for the "submit" event of #login-form and call
 *      event.preventDefault() so the page does not reload.
 *   2. Read and trim the values of #username and #password.
 *   3. Basic checks (empty fields). Show errors in #form-message
 *      using showMessage(text, "error").
 *   4. Send the data with fetch():
 *
 *        const response = await fetch("/api/auth/login", {
 *          method: "POST",
 *          headers: { "Content-Type": "application/json" },
 *          body: JSON.stringify({ username, password })
 *        });
 *        const data = await response.json();
 *
 *   5. If response.ok is true:
 *        window.location.href = "chat.html";
 *      Otherwise show data.error in #form-message.
 *
 * MILESTONE 3: copy your finished Stage 2 version of this file here, then
 * REMOVE any localStorage code. The server now remembers who you are with a
 * session cookie that the browser sends automatically.
 *
 * Look at js/chat.js to see a complete working example of fetch().
 */

const loginForm = document.getElementById("login-form");
const formMessage = document.getElementById("form-message");

// Helper: show a message under the form. type is "error" or "success".
function showMessage(text, type) {
  formMessage.textContent = text;
  formMessage.className = "form-message " + type;
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;

  if (!username || !password) {
    showMessage("Enter your username and password", "error");
    return;
  }

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.error || "Login failed", "error");
      return;
    }

    window.location.href = "chat.html";
  } catch {
    showMessage("Could not connect to the server. Try again.", "error");
  }
});
const showLoginPassword = document.getElementById("show-login-password");
const loginPasswordInput = document.getElementById("password");

showLoginPassword.addEventListener("change", () => {
  loginPasswordInput.type = showLoginPassword.checked ? "text" : "password";
}); 