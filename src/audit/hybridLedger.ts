import type { AuditEvent, Memory } from '../types';
import { hasSensitiveIndicators } from '../ai/privacyRouter';

function median(values: number[]): number | null {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : Math.round((ordered[middle - 1] + ordered[middle]) / 2);
}

export interface HybridLedger {
  sdkCalls: number;
  onDevicePercent: number;
  cloudPercent: number;
  medianOnDeviceLatencyMs: number | null;
  medianCloudLatencyMs: number | null;
  medianOfflineHelperLatencyMs: number | null;
  cloudCallsAvoided: number;
  capsuleExcerptsSent: number;
  capsulePayloadBytesSent: number;
  localOnlyNotes: number;
  demoDataPresent: boolean;
  sessionBytesSent: number;
}

/** Aggregates only persisted AuditEvents and the currently unlocked note list. */
export function aggregateHybridLedger(events: AuditEvent[], memories: Memory[], sessionStartedAt = 0): HybridLedger {
  const successful = events.filter(event => event.status === 'SUCCESS');
  const onDevice = successful.filter(event => event.actualSource === 'SDK_REPORTED_ON_DEVICE');
  const cloud = successful.filter(event => event.actualSource === 'SDK_REPORTED_IN_CLOUD');
  const offline = successful.filter(event => event.actualSource === 'STRICT_ROUTE_SUCCESS');
  const sdkCalls = onDevice.length + cloud.length;
  const localCalls = onDevice.length + offline.length;
  const localOnlyNotes = memories.filter(memory => memory.localOnly || hasSensitiveIndicators(`${memory.title}\n${memory.content}`)).length;
  // A cloud response proves the reviewed payload reached Firebase even if the
  // resulting text later failed local schema validation.
  const cloudEventsWithCapsule = events.filter(event => event.actualSource === 'SDK_REPORTED_IN_CLOUD' && (event.capsuleExcerptCount !== undefined || event.capsulePayloadBytes !== undefined));
  const sessionBytesSent = cloudEventsWithCapsule.filter(event => event.startTime >= sessionStartedAt).reduce((sum, event) => sum + (event.capsulePayloadBytes || 0), 0);
  return {
    sdkCalls,
    onDevicePercent: sdkCalls ? Math.round(onDevice.length * 100 / sdkCalls) : 0,
    cloudPercent: sdkCalls ? Math.round(cloud.length * 100 / sdkCalls) : 0,
    medianOnDeviceLatencyMs: median(onDevice.map(event => event.durationMs)),
    medianCloudLatencyMs: median(cloud.map(event => event.durationMs)),
    medianOfflineHelperLatencyMs: median(offline.map(event => event.durationMs)),
    cloudCallsAvoided: localCalls,
    capsuleExcerptsSent: cloudEventsWithCapsule.reduce((sum, event) => sum + (event.capsuleExcerptCount || 0), 0),
    capsulePayloadBytesSent: cloudEventsWithCapsule.reduce((sum, event) => sum + (event.capsulePayloadBytes || 0), 0),
    localOnlyNotes,
    demoDataPresent: memories.some(memory => memory.id.startsWith('studyflow_')),
    sessionBytesSent,
  };
}

export function formatByteCount(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
