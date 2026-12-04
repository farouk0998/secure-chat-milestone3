INSERT INTO roles (name)
VALUES ('user'), ('moderator'), ('admin');

INSERT INTO permissions (name)
VALUES ('read_messages'), ('send_message'),
       ('delete_any_message'), ('manage_users');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
CROSS JOIN permissions AS p
WHERE r.name IN ('user', 'moderator', 'admin')
  AND (
      p.name IN ('read_messages', 'send_message')
      OR (p.name = 'delete_any_message' AND r.name IN ('moderator', 'admin'))
      OR (p.name = 'manage_users' AND r.name = 'admin')
  );