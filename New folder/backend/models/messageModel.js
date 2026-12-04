/*
 * models/messageModel.js
 * ------------------------------------------------------------
 * YOUR WORK: SQL queries for the chat history.
 *
 * Messages are stored ENCRYPTED. These functions only move the encrypted
 * text in and out of the database. Encrypting and decrypting is done in the
 * route (routes/messages.js) with utils/crypto.js.
 *
 * Read the rules at the top of userModel.js. They apply here too.
 */

const db = require("../db/db");

/*
 * TODO: saveMessage({ chatSessionId, senderId, encryptedText })
 *   Insert one message. The date and time must be set by the DATABASE
 *   (DEFAULT NOW()), not by the browser.
 *   Return { id, sentAt }.
 */
async function saveMessage({ chatSessionId, senderId, encryptedText }) {
  const result = await db.query(
    `INSERT INTO messages (chat_session_id, sender_id, encrypted_text)
     VALUES ($1, $2, $3)
     RETURNING id, sent_at AS "sentAt"`,
    [chatSessionId, senderId, encryptedText]
  );

  return result.rows[0];
}

/*
 * TODO: getMessages({ afterId, limit })
 *   Return the messages with id > afterId, oldest first, at most "limit" rows.
 *   Each row must look like:
 *     {
 *       id, sentAt,
 *       sender,          // the sender's USERNAME (JOIN users)
 *       encryptedText,   // the stored "iv:tag:ciphertext"
 *       wrappedKey       // the wrapped key of the message's chat session (JOIN chat sessions)
 *     }
 *   Hint: ... WHERE m.id > $1 ORDER BY m.id ASC LIMIT $2
 *   Skip messages that were deleted (if you use a "deleted" flag).
 */
async function getMessages({ afterId, limit }) {
  const result = await db.query(
    `SELECT m.id, m.sent_at AS "sentAt", u.username AS sender,
            m.encrypted_text AS "encryptedText", s.wrapped_key AS "wrappedKey"
     FROM messages AS m
     JOIN users AS u ON u.id = m.sender_id
     JOIN chat_sessions AS s ON s.id = m.chat_session_id
     WHERE m.id > $1
     ORDER BY m.id ASC
     LIMIT $2`,
    [afterId, limit]
  );

  return result.rows;
}

/*
 * TODO: deleteMessage(messageId)
 *   Delete the message (or mark it as deleted, your choice: explain it in
 *   your report). Return true if a message was found, false if not.
 *   Hint: result.rowCount tells you how many rows were changed.
 */
async function deleteMessage(messageId) {
  const result = await db.query(
    "DELETE FROM messages WHERE id = $1",
    [messageId]
  );

  return result.rowCount > 0;
}

module.exports = { saveMessage, getMessages, deleteMessage };
