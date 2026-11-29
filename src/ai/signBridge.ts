import { CapsuleGuard } from '../capsule/capsuleGuard';
import { sha256 } from '../crypto/hashing';
import { AuditLogger } from '../audit/auditLogger';
import { classifyPrivacyRoute } from './privacyRouter';
import type { ContextCapsule, InferenceSource } from '../types';

const MAX_CLIP_BYTES = 15 * 1024 * 1024;
const SIGN_MODEL_PROMPT = 'You are an assistive communication aid, not a certified sign-language interpreter. Analyze the provided short video in the stated sign language. Return JSON only with transcript (best-effort plain-language meaning), uncertainty (brief caveat), and confidence (low, medium, or high). Do not guess unclear signs; say when the clip is not interpretable. Never claim certainty.';

export interface SignInterpretation {
  transcript: string;
  uncertainty: string;
  confidence: 'low' | 'medium' | 'high';
  source: InferenceSource;
  durationMs: number;
  attachmentDigest: string;
}

export interface WebAnswer {
  text: string;
  sources: { title: string; uri: string }[];
  searchSuggestionsHtml?: string;
  source: InferenceSource;
  durationMs: number;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

async function approvedModel(capsule: ContextCapsule, excerpts: string[], attachmentDigest?: string, search = false) {
  if (capsule.attachmentDigest !== attachmentDigest) throw new Error('Approved capsule attachment does not match this request.');
  await CapsuleGuard.assertCanTransmit(capsule, excerpts, capsule.selectedMemoryIds);
  const [firebaseAi, firebaseConfig] = await Promise.all([import('firebase/ai'), import('../config/firebase')]);
  const app = firebaseConfig.getFirebaseApp();
  await firebaseConfig.initAppCheck();
  const ai = firebaseAi.getAI(app, { backend: new firebaseAi.GoogleAIBackend() });
  return { firebaseAi, firebaseConfig, model: firebaseAi.getGenerativeModel(ai, {
    model: firebaseConfig.CLOUD_MODEL_ID,
    mode: firebaseAi.InferenceMode.ONLY_IN_CLOUD,
    ...(search ? { tools: [{ googleSearch: {} }] } : {}),
    generationConfig: search ? undefined : {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'object', properties: {
          transcript: { type: 'string' }, uncertainty: { type: 'string' },
          confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
        }, required: ['transcript', 'uncertainty', 'confidence'], additionalProperties: false,
      },
    },
  }) };
}

export async function interpretSignClip(blob: Blob, language: string, capsule: ContextCapsule): Promise<SignInterpretation> {
  if (blob.size === 0 || blob.size > MAX_CLIP_BYTES) throw new Error('Choose a non-empty clip smaller than 15 MB.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const digest = await sha256(bytes);
  if (capsule.attachmentDigest !== digest) throw new Error('The clip changed after review. Prepare and approve the capsule again.');
  const startTime = Date.now();
  const { firebaseAi, firebaseConfig, model } = await approvedModel(capsule, capsule.selectedExcerpts, digest);
  const response = await model.generateContent([
    { text: `${SIGN_MODEL_PROMPT}\nSign language: ${language}. The user approved this exact clip for interpretation.` },
    { inlineData: { mimeType: blob.type || 'video/webm', data: toBase64(bytes) } },
  ]);
  const sdkResponse = response.response;
  if (sdkResponse.inferenceSource !== 'in_cloud') throw new Error('Firebase AI Logic did not report cloud execution; the result was not accepted.');
  let parsed: unknown;
  try { parsed = JSON.parse(sdkResponse.text()); } catch { throw new Error('The model response was not valid structured interpretation.'); }
  if (!parsed || typeof parsed !== 'object') throw new Error('The interpretation was empty.');
  const value = parsed as Record<string, unknown>;
  if (typeof value.transcript !== 'string' || typeof value.uncertainty !== 'string' || !['low', 'medium', 'high'].includes(String(value.confidence))) throw new Error('The model response did not match the expected interpretation format.');
  const durationMs = Date.now() - startTime;
  await AuditLogger.logEvent({ requestId: `sign_${digest.slice(0, 12)}_${startTime}`, taskType: 'SIGN_CLIP_INTERPRETATION', provider: 'FIREBASE_AI_LOGIC', requestedMode: 'CLOUD_AFTER_APPROVAL', actualSource: 'SDK_REPORTED_IN_CLOUD', modelId: firebaseConfig.CLOUD_MODEL_ID, relatedMemoryIds: [], contextDigest: capsule.payloadDigest, startTime, completionTime: Date.now(), durationMs, status: 'SUCCESS', routeReason: 'User approved a digest-locked sign-language video capsule.', capsuleExcerptCount: capsule.selectedExcerpts.length, capsulePayloadBytes: new TextEncoder().encode(JSON.stringify({ purpose: capsule.purpose, attachmentDigest: digest })).byteLength + blob.size });
  return { transcript: value.transcript, uncertainty: value.uncertainty, confidence: value.confidence as SignInterpretation['confidence'], source: 'SDK_REPORTED_IN_CLOUD', durationMs, attachmentDigest: digest };
}

export async function searchFromApprovedText(query: string, capsule: ContextCapsule): Promise<WebAnswer> {
  const trimmed = query.trim();
  if (!trimmed || trimmed.length > 2000) throw new Error('Review a search question under 2,000 characters.');
  const route = classifyPrivacyRoute(trimmed, 'SECOND_OPINION');
  if (route.sensitive) throw new Error('This text appears sensitive, so web search is disabled. Keep it on this device.');
  const excerpts = capsule.selectedExcerpts;
  if (excerpts.length !== 1 || excerpts[0] !== trimmed || capsule.attachmentDigest) throw new Error('The approved search capsule does not match this reviewed question.');
  const startTime = Date.now();
  const { firebaseAi, firebaseConfig, model } = await approvedModel(capsule, excerpts, undefined, true);
  const response = await model.generateContent(`Answer this user-approved question using Google Search when useful. Clearly distinguish sourced facts from uncertainty. Question: ${trimmed}`);
  const sdkResponse = response.response;
  if (sdkResponse.inferenceSource !== 'in_cloud') throw new Error('Firebase AI Logic did not report cloud execution; the result was not accepted.');
  const metadata = sdkResponse.candidates?.[0]?.groundingMetadata;
  const sources = (metadata?.groundingChunks || []).flatMap(chunk => chunk.web?.uri ? [{ title: chunk.web.title || chunk.web.uri, uri: chunk.web.uri }] : []);
  const durationMs = Date.now() - startTime;
  await AuditLogger.logEvent({ requestId: `search_${startTime}`, taskType: 'SIGN_BRIDGE_WEB_SEARCH', provider: 'FIREBASE_AI_LOGIC', requestedMode: 'CLOUD_AFTER_APPROVAL', actualSource: 'SDK_REPORTED_IN_CLOUD', modelId: firebaseConfig.CLOUD_MODEL_ID, relatedMemoryIds: [], contextDigest: capsule.payloadDigest, startTime, completionTime: Date.now(), durationMs, status: 'SUCCESS', routeReason: 'User reviewed and approved a digest-locked search question.', capsuleExcerptCount: 1, capsulePayloadBytes: new TextEncoder().encode(JSON.stringify({ purpose: capsule.purpose, approvedExcerpts: excerpts })).byteLength });
  return { text: sdkResponse.text(), sources, searchSuggestionsHtml: metadata?.searchEntryPoint?.renderedContent, source: 'SDK_REPORTED_IN_CLOUD', durationMs };
}
