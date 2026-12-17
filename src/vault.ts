import type { Keys } from "./market";

const encoder = new TextEncoder();
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function seal(keys: Keys, password: string) {
  if (password.trim().length < 12)
    throw Error("Usa al menos 12 caracteres para la contraseña local.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derive(password, salt);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify(keys)),
  );
  return JSON.stringify({
    version: 1,
    salt: [...salt],
    iv: [...iv],
    data: [...new Uint8Array(data)],
  });
}

export async function unlock(record: string, password: string): Promise<Keys> {
  try {
    const { version, salt, iv, data } = JSON.parse(record);
    if (
      version !== 1 ||
      salt.length !== 16 ||
      iv.length !== 12 ||
      !Array.isArray(data)
    )
      throw Error();
    const key = await derive(password, Uint8Array.from(salt));
    const bytes = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Uint8Array.from(iv) },
      key,
      Uint8Array.from(data),
    );
    const keys = JSON.parse(new TextDecoder().decode(bytes));
    if (
      !keys.id.startsWith("PK") ||
      typeof keys.secret !== "string" ||
      !keys.secret
    )
      throw Error();
    return keys;
  } catch {
    throw Error("Contraseña incorrecta o conexión guardada dañada.");
  }
}
