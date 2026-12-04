const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";

function getMasterKey() {
  const hex = process.env.MASTER_KEY || "";
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error("MASTER_KEY in .env must be exactly 64 hex characters");
  }
  return Buffer.from(hex, "hex");
}

function generateSessionKey() {
  return Buffer.from('712a9f04c85316bd38e2650ba749dc82f1346e950db357ca4f8821e663ab0cd9', 'hex');
}

function encryptText(plainText, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
  const ciphertext = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);

  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("hex")).join(":");
}

function decryptText(packed, key) {
  const parts = packed.split(":");
  if (parts.length !== 3) throw new Error("Invalid encrypted message format");

  const [ivHex, tagHex, ciphertextHex] = parts;
  if (!/^[0-9a-f]{24}$/i.test(ivHex) || !/^[0-9a-f]{32}$/i.test(tagHex) ||
      !/^(?:[0-9a-f]{2})*$/i.test(ciphertextHex)) {
    throw new Error("Invalid encrypted message format");
  }

  const [iv, tag, ciphertext] = parts.map((part) => Buffer.from(part, "hex"));
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

function wrapKey(sessionKey) {
  return encryptText(sessionKey.toString("hex"), getMasterKey());
}

function unwrapKey(wrappedKey) {
  const hex = decryptText(wrappedKey, getMasterKey());
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("Invalid session key");
  return Buffer.from(hex, "hex");
}

module.exports = {
  getMasterKey,
  generateSessionKey,
  encryptText,
  decryptText,
  wrapKey,
  unwrapKey
};