/*
 * admin.js
 * ------------------------------------------------------------
 * YOUR WORK: the admin panel.
 *
 * Steps:
 *   1. On page load call GET /api/admin/users.
 *        401 -> go to index.html     403 -> show "Admins only" in #admin-message
 *   2. For every user, create one <tr> in #users-body (see the example row
 *      in admin.html). Build the elements with document.createElement and
 *      set text with textContent (NEVER innerHTML).
 *   3. In the last cell, add a <select> with the three roles (select the
 *      user's current role) and a "Save" button.
 *   4. On "Save": send
 *        PATCH /api/admin/users/<id>/role   body: { "role": "<chosen role>" }
 *      Then show success or the error message from the server.
 *
 * Look at the api() helper in chat.js: you can copy it here.
 */

const usersBody = document.getElementById("users-body");
const adminMessage = document.getElementById("admin-message");

function showMessage(text, type) {
  adminMessage.textContent = text;
  adminMessage.className = "form-message " + type;
}

function addUserRow(user) {
  const row = usersBody.insertRow();
  row.insertCell().textContent = user.username;

  const roleCell = row.insertCell();
  roleCell.textContent = user.role;
  row.insertCell().textContent = new Date(user.createdAt).toLocaleDateString();

  const actions = row.insertCell();
  const select = document.createElement("select");

  for (const role of ["user", "moderator", "admin"]) {
    const option = document.createElement("option");
    option.value = role;
    option.textContent = role;
    select.append(option);
  }

  select.value = user.role;

  const save = document.createElement("button");
  save.type = "button";
  save.className = "btn btn-small";
  save.textContent = "Save";

  save.addEventListener("click", async () => {
    save.disabled = true;

    try {
      const response = await fetch(`/api/admin/users/${user.id}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: select.value })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update role");

      roleCell.textContent = data.user.role;
      select.value = data.user.role;
      showMessage(`Updated role for ${user.username}`, "success");
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      save.disabled = false;
    }
  });

  actions.append(select, save);
}

async function loadUsers() {
  try {
    const response = await fetch("/api/admin/users");

    if (response.status === 401) {
      window.location.href = "index.html";
      return;
    }

    if (response.status === 403) {
      showMessage("Admins only", "error");
      return;
    }

    if (!response.ok) throw new Error("Could not load users");

    const { users } = await response.json();
    usersBody.replaceChildren();
    users.forEach(addUserRow);
  } catch (error) {
    showMessage(error.message, "error");
  }
}

loadUsers();
