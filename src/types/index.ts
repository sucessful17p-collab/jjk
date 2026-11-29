export interface EvidenceReference {
  memoryId: string;
  memoryVersion: number;
  quote: string;
  startOffset: number;
  endOffset: number;
  quoteHash: string; // SHA-256 hash of the verbatim quote
}

export type ClaimClassification =
  | "verbatim"
  | "source_linked_interpretation"
  | "inference"
  | "conflicting"
  | "insufficient";

export interface MemoryClaim {
  id: string;
  text: string;
  evidence: EvidenceReference[];
  classification: ClaimClassification;
  confidenceExplanation?: string;
}

export interface MemoryReceipt {
  query: string;
  answerText: string;
  claims: MemoryClaim[];
  isVerified: boolean;
  generatedAt: number;
  processingSource: InferenceSource;
  capsuleId?: string;
  failedInvariants?: string[];
}

export interface MemoryVersion {
  version: number;
  content: string;
  timestamp: number;
  title: string;
}

export interface CaptureProvenance {
  type: 'manual' | 'webpage';
  capturedAt: number;
  reason: string;
  sourceUrl?: string;
  sourceTitle?: string;
  /** Exact selected excerpt supplied by the source page. */
  excerpt?: string;
  captureSignal?: 'manual' | 'highlighted_selection';
  excerptTruncated?: boolean;
  localSummary?: string;
}

export interface EncryptedRecord {
  id: string;
  ciphertext: string; // Base64 AES-GCM-256
  iv: string;         // Base64 96-bit IV
  authTag: string;    // Base64 128-bit Tag
  createdAt: number;
  updatedAt: number;
  isArchived: boolean;
  version: number;
}

export interface Memory {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  isArchived: boolean;
  version: number;
  history?: MemoryVersion[];
  capture?: CaptureProvenance;
  /** User-marked or conservatively detected local-only classification. */
  localOnly?: boolean;
}

export interface VaultMetadata {
  id: string;
  kdfAlgorithm: "Argon2id" | "PBKDF2";
  salt: string;        // Base64
  wrappedKey: string;  // Base64
  wrapIv: string;      // Base64
  iterations: number;
  memoryCost: number;
  parallelism: number;
  recoveryHash: string;
  createdAt: number;
}

export interface ContextCapsule {
  id: string;
  purpose: string;
  selectedMemoryIds: string[];
  selectedExcerpts: string[];
  excludedMemoryIds: string[];
  payloadDigest: string; // SHA-256 of canonical payload
  /** Digest of an ephemeral attachment approved alongside this capsule. */
  attachmentDigest?: string;
  approvedAt?: number;
  status: "draft" | "awaiting_approval" | "approved" | "sent" | "cancelled";
}

export type RelationshipType = "RELATED_TO" | "DERIVED_FROM" | "CONTRADICTS";
export type RelationshipProvenance = "USER_CONFIRMED" | "AI_SUGGESTED";

export interface MemoryRelationship {
  id: string;
  sourceMemoryId: string;
  targetMemoryId: string;
  type: RelationshipType;
  provenance: RelationshipProvenance;
  rationale?: string;
  createdAt: number;
}

export type PrivacyMode =
  | "LOCAL_ONLY"
  | "CLOUD_AFTER_APPROVAL"
  | "LOCAL_THEN_ASK"
  | "AUTOMATIC_FALLBACK";

export type InferenceSource =
  | "SDK_REPORTED_ON_DEVICE"
  | "SDK_REPORTED_IN_CLOUD"
  | "STRICT_ROUTE_SUCCESS"
  | "UNKNOWN"
  | "FAILED";

export interface AuditEvent {
  id: string;
  requestId: string;
  taskType: string;
  provider: "CHROME_PROMPT_API" | "FIREBASE_AI_LOGIC" | "FIREBASE_AI_LOGIC_ON_DEVICE" | "LOCAL_RULE_PROCESSOR" | "SIMULATED_TEST";
  requestedMode: PrivacyMode;
  actualSource: InferenceSource;
  modelId: string;
  relatedMemoryIds: string[];
  contextDigest?: string;
  startTime: number;
  completionTime: number;
  durationMs: number;
  status: "SUCCESS" | "FAILED" | "CANCELLED" | "REJECTED";
  errorCategory?: string;
  routeReason?: string;
  capsuleExcerptCount?: number;
  capsulePayloadBytes?: number;
}
