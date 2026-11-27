import '@testing-library/jest-dom';
import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';

// Polyfill Web Crypto API in Node/jsdom test environment if needed
if (!globalThis.crypto) {
  // @ts-ignore
  globalThis.crypto = webcrypto;
} else if (!globalThis.crypto.subtle && webcrypto.subtle) {
  // @ts-ignore
  globalThis.crypto.subtle = webcrypto.subtle;
}
