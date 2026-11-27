import { db } from '../db/database';
import { vault } from '../crypto/vault';
import type { EncryptedRecord, VaultMetadata } from '../types';

export interface SyncResult { uploaded: number; downloaded: number; userEmail: string | null }

/** Explicitly invoked, App Check protected Google sign-in and ciphertext-only
 * Firestore sync. No decrypted memories, recovery verifier, or raw key is sent. */
export async function syncEncryptedVault(): Promise<SyncResult> {
  if (!vault.isUnlocked()) throw new Error('Unlock this vault before syncing.');
  const [{ getAuth, GoogleAuthProvider, signInWithPopup }, { getFirestore, collection, doc, getDoc, getDocs, setDoc, writeBatch }, config] = await Promise.all([
    import('firebase/auth'), import('firebase/firestore'), import('../config/firebase'),
  ]);
  const app = config.getFirebaseApp();
  await config.initAppCheck();
  const auth = getAuth(app);
  const credential = await signInWithPopup(auth, new GoogleAuthProvider());
  const store = getFirestore(app);
  const uid = credential.user.uid;
  const meta = await db.vaultMeta.get('vault-primary');
  if (!meta) throw new Error('No local vault metadata found.');
  const local = await db.encryptedMemories.toArray();

  const userRoot = `users/${uid}`;
  const vaultRef = doc(store, userRoot, 'vaults', 'vault-primary');
  const cloudVault = await getDoc(vaultRef);
  let syncedVaultMeta: VaultMetadata = meta;
  if (cloudVault.exists()) {
    const cloudMeta = cloudVault.data() as Partial<VaultMetadata>;
    if (!cloudMeta.salt || !cloudMeta.wrappedKey) throw new Error('The cloud vault metadata is incomplete.');
    if (cloudMeta.salt !== meta.salt || cloudMeta.wrappedKey !== meta.wrappedKey) {
      throw new Error('This device uses a different vault key. Restore the matching encrypted vault backup and unlock it before syncing; automatic key adoption is blocked.');
    }
    syncedVaultMeta = { ...meta, ...cloudMeta, id: 'vault-primary', recoveryHash: meta.recoveryHash || '' } as VaultMetadata;
    await db.vaultMeta.put(syncedVaultMeta);
  } else {
    // Recovery phrase verifier remains local; the passphrase-wrapped key is
    // sufficient to unlock the synced ciphertext on another device.
    const { recoveryHash: _recoveryHash, ...syncMeta } = meta;
    await setDoc(vaultRef, syncMeta);
  }

  const remoteRef = collection(store, userRoot, 'encryptedRecords');
  const remoteSnapshot = await getDocs(remoteRef);
  const byId = new Map<string, EncryptedRecord>();
  for (const item of local) byId.set(item.id, item);
  for (const remoteDoc of remoteSnapshot.docs) {
    const item = remoteDoc.data() as EncryptedRecord;
    if (!item.id || item.id !== remoteDoc.id || typeof item.ciphertext !== 'string' || typeof item.iv !== 'string' || typeof item.authTag !== 'string' || !Number.isFinite(item.updatedAt) || !Number.isFinite(item.createdAt) || typeof item.isArchived !== 'boolean' || !Number.isInteger(item.version)) continue;
    const existing = byId.get(item.id);
    if (!existing || item.updatedAt > existing.updatedAt) byId.set(item.id, item);
  }

  const merged = [...byId.values()];
  if (merged.some(record => record.ciphertext.length > 900_000)) throw new Error('At least one encrypted record is too large for Firestore sync. Export an encrypted backup instead.');
  const remoteIds = new Set(remoteSnapshot.docs.map(item => item.id));
  const toUpload = merged.filter(item => !remoteIds.has(item.id) || item.updatedAt > (remoteSnapshot.docs.find(docItem => docItem.id === item.id)?.data().updatedAt ?? 0));
  for (let start = 0; start < toUpload.length; start += 400) {
    const batch = writeBatch(store);
    for (const record of toUpload.slice(start, start + 400)) batch.set(doc(store, userRoot, 'encryptedRecords', record.id), record);
    await batch.commit();
  }
  const toDownload = merged.filter(item => !local.some(localItem => localItem.id === item.id));
  const toUpdate = merged.filter(item => {
    const old = local.find(localItem => localItem.id === item.id);
    return old && item.updatedAt > old.updatedAt;
  });
  await db.encryptedMemories.bulkPut([...toDownload, ...toUpdate]);
  // Keep remote vault metadata locally, but preserve this device's local-only recovery verifier.
  if (!cloudVault.exists()) await db.vaultMeta.put({ ...meta });
  return { uploaded: toUpload.length, downloaded: toDownload.length + toUpdate.length, userEmail: credential.user.email };
}
