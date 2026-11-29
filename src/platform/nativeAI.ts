import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NativeInferenceResult {
  output: string;
  inferenceSource: 'ON_DEVICE' | 'IN_CLOUD';
  modelIdentifier: string;
  durationMs: number;
  capsuleExcerptCount?: number;
}

export interface NativeModelStatus {
  status: string;
  modelName: string;
  modelCategory: 'PREVIEW';
}

export interface NativeFirebaseStatus {
  configured: boolean;
}

interface ApprovedCapsuleRequest {
  status: string;
  approvedAt: number;
  purpose: string;
  selectedExcerpts: string[];
  selectedMemoryIds: string[];
  payloadDigest: string;
  taskType: string;
}

interface NativeAIPlugin {
  generateLocal(options: { prompt: string; systemInstruction: string }): Promise<NativeInferenceResult>;
  generateCloudFromCapsule(options: ApprovedCapsuleRequest): Promise<NativeInferenceResult>;
  getOnDeviceStatus(): Promise<NativeModelStatus>;
  downloadOnDeviceModel(): Promise<NativeModelStatus>;
  getFirebaseStatus(): Promise<NativeFirebaseStatus>;
}

export const NativeAI = registerPlugin<NativeAIPlugin>('NativeAI');

export function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
