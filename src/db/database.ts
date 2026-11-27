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

export interface DeferredEnrichment {
  memoryId: string;
  queuedAt: number;
  state: 'WAITING_FOR_CONNECTION' | 'READY_FOR_REVIEW';
}

export class MindVaultDatabase extends Dexie {
  public vaultMeta!: Table<VaultMetadata, string>;
  public encryptedMemories!: Table<EncryptedRecord, string>;
  public relationships!: Table<MemoryRelationship, string>;
  public auditEvents!: Table<AuditEvent, string>;
  public gemsFeedback!: Table<GemsFeedback, string>;
  public deferredEnrichment!: Table<DeferredEnrichment, string>;

  constructor() {
    super('MindVaultDB');
    this.version(1).stores({
      vaultMeta: 'id',
      encryptedMemories: 'id, updatedAt, isArchived, version',
      relationships: 'id, sourceMemoryId, targetMemoryId, type, provenance',
      auditEvents: 'id, requestId, taskType, startTime, status',
      gemsFeedback: 'id, memoryId, status, snoozeUntil',
    });
    this.version(2).stores({
      vaultMeta: 'id',
      encryptedMemories: 'id, updatedAt, isArchived, version',
      relationships: 'id, sourceMemoryId, targetMemoryId, type, provenance',
      auditEvents: 'id, requestId, taskType, startTime, status',
      gemsFeedback: 'id, memoryId, status, snoozeUntil',
      deferredEnrichment: 'memoryId, queuedAt, state',
    });
  }
}

export const db = new MindVaultDatabase();
