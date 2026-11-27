import { argon2id } from 'hash-wasm';

export interface KdfParams {
  iterations: number;
  memoryCost: number; // in KiB
  parallelism: number;
  hashLength: number; // in bytes
}

export const DEFAULT_ARGON2_PARAMS: KdfParams = {
  iterations: 3,
  memoryCost: 65536, // 64 MiB (OWASP recommendation)
  parallelism: 4,
  hashLength: 32,    // 256 bits
};

/**
 * Derives a 256-bit Key Encryption Key (KEK) using Argon2id.
 * Falls back to PBKDF2 (SHA-256, 100,000 iterations) if WASM is unavailable.
 */
export async function deriveKeyEncryptionKey(
  passphrase: string,
  salt: Uint8Array,
  params: KdfParams = DEFAULT_ARGON2_PARAMS
): Promise<{ rawKey: Uint8Array; algorithm: "Argon2id" | "PBKDF2" }> {
  try {
    const hash = await argon2id({
      password: passphrase,
      salt,
      iterations: params.iterations,
      memorySize: params.memoryCost,
      parallelism: params.parallelism,
      hashLength: params.hashLength,
      outputType: 'binary',
    });
    return { rawKey: hash, algorithm: 'Argon2id' };
  } catch (err) {
    console.warn('Argon2id WASM failed, falling back to Web Crypto PBKDF2:', err);
    // Secure fallback: PBKDF2 with SHA-256 and 100,000 iterations
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return { rawKey: new Uint8Array(derivedBits), algorithm: 'PBKDF2' };
  }
}
