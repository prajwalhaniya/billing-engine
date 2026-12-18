import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

const SCRYPT_OPTIONS: ScryptOptions = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH_BYTES = 64;
const SALT_LENGTH_BYTES = 16;
const HASH_PREFIX = "scrypt";

export const MIN_PASSWORD_LENGTH = 10;

export async function hashPassword(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH_BYTES);
    const derivedKey = await deriveKey(password, salt);
    return [HASH_PREFIX, salt.toString("base64"), derivedKey.toString("base64")].join("$");
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const [prefix, saltBase64, keyBase64] = storedHash.split("$");
    if (prefix !== HASH_PREFIX || !saltBase64 || !keyBase64) {
        return false;
    }

    const expectedKey = Buffer.from(keyBase64, "base64");
    const derivedKey = await deriveKey(password, Buffer.from(saltBase64, "base64"));
    return derivedKey.length === expectedKey.length && timingSafeEqual(derivedKey, expectedKey);
}

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scrypt(password, salt, KEY_LENGTH_BYTES, SCRYPT_OPTIONS, (error, derivedKey) => {
            if (error) {
                reject(error);
                return;
            }
            resolve(derivedKey);
        });
    });
}
