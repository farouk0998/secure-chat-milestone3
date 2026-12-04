const signupForm = document.getElementById("signup-form");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const confirmInput = document.getElementById("confirm-password");
const strengthMeter = document.getElementById("strength-meter");
const strengthFill = document.getElementById("strength-bar-fill");
const strengthText = document.getElementById("strength-text");
const strengthFeedback = document.getElementById("strength-feedback");
const formMessage = document.getElementById("form-message");
const showPassword = document.getElementById("show-password");
const submitButton = signupForm.querySelector('button[type="submit"]');

function showMessage(text, type) {
  formMessage.textContent = text;
  formMessage.className = `form-message ${type}`;
}

function checkStrength(password) {
  const feedback = [];

  if (password.length < 8) feedback.push("Use at least 8 characters");
  if (!/[A-Z]/.test(password)) feedback.push("Add an uppercase letter");
  if (!/[a-z]/.test(password)) feedback.push("Add a lowercase letter");
  if (!/[0-9]/.test(password)) feedback.push("Add a number");
  if (!/[^A-Za-z0-9\s]/.test(password)) feedback.push("Add a special character");

  const score = 5 - feedback.length;
  let strength = "weak";

  if (score === 5) {
    strength = "strong";
  } else if (score >= 3 && password.length >= 8) {
    strength = "medium";
  }

  return { score, strength, feedback };
}

passwordInput.addEventListener("input", () => {
  const password = passwordInput.value;
  const { score, strength, feedback } = checkStrength(password);

  strengthMeter.className = password ? `strength-meter ${strength}` : "strength-meter";
  strengthFill.style.width = `${score * 20}%`;
  strengthFill.style.backgroundColor = strength === "medium" ? "#eab308" : "";
  strengthText.textContent = password
    ? `Strength: ${strength[0].toUpperCase()}${strength.slice(1)}`
    : "Strength: -";

  strengthFeedback.replaceChildren();

  if (!password) return;

  for (const tip of feedback) {
    const item = document.createElement("li");
    item.textContent = tip;
    strengthFeedback.append(item);
  }
});

if (showPassword) {
  showPassword.addEventListener("change", () => {
    const type = showPassword.checked ? "text" : "password";
    passwordInput.type = type;
    confirmInput.type = type;
  });
}

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitButton.disabled) return;

  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  if (!username || !password || !confirmInput.value) {
    showMessage("Please fill in all fields.", "error");
    return;
  }

  if (password !== confirmInput.value) {
    showMessage("Passwords do not match.", "error");
    return;
  }

  if (new TextEncoder().encode(password).length > 72) {
    showMessage("Use a password of at most 72 bytes.", "error");
    return;
  }

  if (checkStrength(password).strength === "weak") {
    showMessage("Choose a stronger password.", "error");
    return;
  }

  submitButton.disabled = true;

  try {
    const response = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.error || "Signup failed.", "error");
      submitButton.disabled = false;
      return;
    }

    showMessage("Account created successfully!", "success");
    setTimeout(() => window.location.assign("index.html"), 1500);
  } catch {
    showMessage("Could not complete signup. Please try again.", "error");
    submitButton.disabled = false;
  }
});
