import Dexie, { type Table } from 'dexie';
import type {
  EncryptedRecord,
  VaultMetadata,
  MemoryRelationship,
  AuditEvent,
} from '../types';

export interface GemsFeedback {
  id: string; // `${memoryId}_${contextMemoryId}`
  memoryId: string;
  contextMemoryId?: string;
  status: 'DISMISSED' | 'SNOOZED' | 'ACCEPTED';
  updatedAt: number;
  snoozeUntil?: number;
}

export class MindVaultDatabase extends Dexie {
  public vaultMeta!: Table<VaultMetadata, string>;
  public encryptedMemories!: Table<EncryptedRecord, string>;
  public relationships!: Table<MemoryRelationship, string>;
  public auditEvents!: Table<AuditEvent, string>;
  public gemsFeedback!: Table<GemsFeedback, string>;

  constructor() {
    super('MindVaultDB');
    this.version(1).stores({
      vaultMeta: 'id',
      encryptedMemories: 'id, updatedAt, isArchived, version',
      relationships: 'id, sourceMemoryId, targetMemoryId, type, provenance',
      auditEvents: 'id, requestId, taskType, startTime, status',
      gemsFeedback: 'id, memoryId, status, snoozeUntil',
    });
  }
}

export const db = new MindVaultDatabase();
