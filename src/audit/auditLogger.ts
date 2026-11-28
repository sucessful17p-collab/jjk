import { db } from '../db/database';
import type { AuditEvent } from '../types';

export class AuditLogger {
  /**
   * Persists a privacy-compliant audit record into IndexedDB.
   */
  public static async logEvent(event: Omit<AuditEvent, 'id'>): Promise<AuditEvent> {
    const fullEvent: AuditEvent = {
      ...event,
      id: 'audit_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now(),
    };

    try {
      await db.auditEvents.put(fullEvent);
    } catch (err) {
      console.error('Failed to log audit event', err);
    }

    return fullEvent;
  }

  /**
   * Retrieves recent audit events, sorted chronologically descending.
   */
  public static async getRecentEvents(limit: number = 50): Promise<AuditEvent[]> {
    try {
      const events = await db.auditEvents.toArray();
      return events.sort((a, b) => b.startTime - a.startTime).slice(0, limit);
    } catch (err) {
      console.error('Failed to retrieve audit events', err);
      return [];
    }
  }

  public static async getAllEvents(): Promise<AuditEvent[]> {
    try {
      const events = await db.auditEvents.toArray();
      return events.sort((a, b) => b.startTime - a.startTime);
    } catch (err) {
      console.error('Failed to retrieve audit events', err);
      return [];
    }
  }

  /**
   * Clears audit history.
   */
  public static async clearAuditHistory(): Promise<void> {
    try {
      await db.auditEvents.clear();
    } catch (err) {
      console.error('Failed to clear audit events', err);
    }
  }
}
