import { TASK_REGISTRY, type TaskType } from './taskRegistry';
import { CapabilityResolver } from './capabilityResolver';
import { LocalInferenceProvider } from './localInference';
import { CloudInferenceProvider } from './cloudInference';
import { AuditLogger } from '../audit/auditLogger';
import type { PrivacyMode, ContextCapsule, InferenceSource } from '../types';
import { classifyPrivacyRoute } from './privacyRouter';
import { getRoutingThreshold } from '../config/routingConfig';
import { memoryRepo } from '../db/memoryRepo';

export interface RouterRequest {
  taskType: TaskType;
  input: unknown;
  mode?: PrivacyMode;
  contextCapsule?: ContextCapsule;
  relatedMemoryIds?: string[];
}

export interface RouterResponse<T = unknown> {
  success: boolean;
  data?: T;
  source: InferenceSource;
  modelIdentifier: string;
  durationMs: number;
  error?: string;
  requestId: string;
  routeReason?: string;
}

export class HybridRouter {
  /**
   * Executes an AI request through the strict state machine.
   */
  public static async route<T = unknown>(req: RouterRequest): Promise<RouterResponse<T>> {
    const requestId = 'req_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();
    const startTime = Date.now();
    const route = classifyPrivacyRoute({ input: req.input, approvedExcerpts: req.contextCapsule?.selectedExcerpts, purpose: req.contextCapsule?.purpose }, req.taskType, getRoutingThreshold().maxOnDeviceChars);

    // 1. VALIDATE_REQUEST
    const taskDef = TASK_REGISTRY[req.taskType];
    if (!taskDef) {
      await this.recordFailure(requestId, req, startTime, 'UNSUPPORTED_TASK', 'Task is not in TaskRegistry');
      return {
        success: false,
        source: 'FAILED',
        modelIdentifier: 'none',
        durationMs: 0,
        error: `Unsupported task: ${req.taskType}`,
        requestId,
        routeReason: route.reason,
      };
    }

    const inputValidation = taskDef.inputSchema.safeParse(req.input);
    if (!inputValidation.success) {
      await this.recordFailure(requestId, req, startTime, 'INVALID_INPUT', inputValidation.error.message);
      return {
        success: false,
        source: 'FAILED',
        modelIdentifier: 'none',
        durationMs: 0,
        error: `Invalid input schema for ${req.taskType}: ${inputValidation.error.message}`,
        requestId,
        routeReason: route.reason,
      };
    }

    // Determine target mode
    const mode = req.mode || taskDef.defaultMode;
    const isCloudMode = mode === 'CLOUD_AFTER_APPROVAL' || mode === 'AUTOMATIC_FALLBACK';
    if (route.sensitive && isCloudMode) {
      const reason = `${route.reason} Cloud routing was blocked.`;
      await this.recordFailure(requestId, req, startTime, 'SENSITIVE_LOCAL_ONLY', reason);
      return { success: false, source: 'FAILED', modelIdentifier: 'none', durationMs: Date.now() - startTime, error: reason, requestId, routeReason: reason };
    }

    // 2. CHECK_CONSENT & CAPSULE
    if (mode === 'CLOUD_AFTER_APPROVAL' || req.taskType === 'SYNTHESIZE_MEMORIES') {
      if (!req.contextCapsule) {
        await this.recordFailure(requestId, req, startTime, 'CONSENT_DENIED', 'Missing Context Capsule');
        return {
          success: false,
          source: 'FAILED',
          modelIdentifier: 'none',
          durationMs: 0,
          error: 'Cloud reasoning requires an approved Private Context Capsule.',
          requestId,
          routeReason: route.reason,
        };
      }

      if (req.contextCapsule.status !== 'approved') {
        await this.recordFailure(requestId, req, startTime, 'CONSENT_DENIED', 'Capsule not approved');
        return {
          success: false,
          source: 'FAILED',
          modelIdentifier: 'none',
          durationMs: 0,
          error: `Context Capsule has not been approved by user (status: ${req.contextCapsule.status}).`,
          requestId,
        };
      }

      for (const memoryId of req.contextCapsule.selectedMemoryIds) {
        const sourceMemory = await memoryRepo.getDecryptedById(memoryId);
        if (sourceMemory && (sourceMemory.localOnly || classifyPrivacyRoute(sourceMemory.content, req.taskType).sensitive)) {
          const reason = 'This capsule includes a note marked local-only or classified as sensitive. Remove it before cloud processing.';
          await this.recordFailure(requestId, req, startTime, 'LOCAL_ONLY_NOTE', reason);
          return { success: false, source: 'FAILED', modelIdentifier: 'none', durationMs: Date.now() - startTime, error: reason, requestId, routeReason: reason };
        }
      }
    }

    // 3. CHECK_MODEL_READINESS & SELECT_PERMITTED_PROVIDER
    let outputRaw = '';
    let execSource: InferenceSource = 'FAILED';
    let modelId = '';
    let duration = 0;

    try {
      if (mode === 'LOCAL_ONLY') {
        const prompt = JSON.stringify(req.input);
        const res = await LocalInferenceProvider.execute(prompt, undefined, req.taskType);
        outputRaw = res.output;
        execSource = res.source;
        modelId = res.modelIdentifier;
        duration = res.durationMs;
      } else if (mode === 'CLOUD_AFTER_APPROVAL') {
        const res = await CloudInferenceProvider.executeWithCapsule(req.contextCapsule!, req.taskType);
        outputRaw = res.output;
        execSource = res.source;
        modelId = res.modelIdentifier;
        duration = res.durationMs;
      } else if (mode === 'LOCAL_THEN_ASK') {
        // Try local first
        try {
          const prompt = JSON.stringify(req.input);
          const res = await LocalInferenceProvider.execute(prompt, undefined, req.taskType);
          outputRaw = res.output;
          execSource = res.source;
          modelId = res.modelIdentifier;
          duration = res.durationMs;
        } catch (localErr) {
          // In LOCAL_THEN_ASK, never silently fallback to cloud
          await this.recordFailure(requestId, req, startTime, 'LOCAL_EXECUTION_FAILED', 'Local failed, user prompt required');
          return {
            success: false,
            source: 'FAILED',
            modelIdentifier: 'none',
            durationMs: Date.now() - startTime,
            error: 'Local execution failed. User confirmation is required before attempting cloud reasoning.',
            requestId,
            routeReason: route.reason,
          };
        }
      } else if (mode === 'AUTOMATIC_FALLBACK') {
        if (!req.contextCapsule || req.contextCapsule.status !== 'approved') {
          throw new Error('Automatic cloud fallback requires pre-approved Context Capsule.');
        }
        try {
          const prompt = JSON.stringify(req.input);
          const res = await LocalInferenceProvider.execute(prompt);
          outputRaw = res.output;
          execSource = res.source;
          modelId = res.modelIdentifier;
          duration = res.durationMs;
        } catch (e) {
          const res = await CloudInferenceProvider.executeWithCapsule(req.contextCapsule, req.taskType);
          outputRaw = res.output;
          execSource = res.source;
          modelId = res.modelIdentifier;
          duration = res.durationMs;
        }
      }

      // 4. VALIDATE_OUTPUT
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(outputRaw);
      } catch (jsonErr) {
        // If raw string returned, wrap appropriately
        parsedJson = { answer: outputRaw, classification: 'verbatim', extractedQuotes: [] };
      }

      const outputValidation = taskDef.outputSchema.safeParse(parsedJson);
      if (!outputValidation.success) {
        const message = `Model output did not match the ${req.taskType} response schema: ${outputValidation.error.message}`;
        await this.recordFailure(requestId, req, startTime, 'INVALID_MODEL_OUTPUT', message, execSource === 'SDK_REPORTED_IN_CLOUD');
        return {
          success: false,
          source: 'FAILED',
          modelIdentifier: modelId || 'none',
          durationMs: Date.now() - startTime,
          error: message,
          requestId,
        };
      }

      // 5. RECORD_RESULT
      const completionTime = Date.now();
      const capsulePayload = req.contextCapsule ? JSON.stringify({
        task: req.taskType,
        purpose: req.contextCapsule.purpose,
        approvedExcerpts: req.taskType === 'SECOND_OPINION'
          ? req.contextCapsule.selectedExcerpts.map((quote, index) => ({ noteId: req.contextCapsule!.selectedMemoryIds[index], quote }))
          : req.contextCapsule.selectedExcerpts,
      }) : '';
      await AuditLogger.logEvent({
        requestId,
        taskType: req.taskType,
        provider: execSource === 'SDK_REPORTED_IN_CLOUD'
          ? 'FIREBASE_AI_LOGIC'
          : modelId.includes('Firebase AI Logic')
            ? 'FIREBASE_AI_LOGIC_ON_DEVICE'
            : modelId.includes('Rule Processor')
              ? 'LOCAL_RULE_PROCESSOR'
              : 'CHROME_PROMPT_API',
        requestedMode: mode,
        actualSource: execSource,
        modelId,
        relatedMemoryIds: req.relatedMemoryIds || req.contextCapsule?.selectedMemoryIds || [],
        contextDigest: req.contextCapsule?.payloadDigest,
        startTime,
        completionTime,
        durationMs: duration || (completionTime - startTime),
        status: 'SUCCESS',
        routeReason: route.reason,
        ...(execSource === 'SDK_REPORTED_IN_CLOUD' && req.contextCapsule ? {
          capsuleExcerptCount: req.contextCapsule.selectedExcerpts.length,
          capsulePayloadBytes: new TextEncoder().encode(capsulePayload).byteLength,
        } : {}),
      });

      return {
        success: true,
        data: (outputValidation.success ? outputValidation.data : parsedJson) as T,
        source: execSource,
        modelIdentifier: modelId,
        durationMs: duration,
        requestId,
        routeReason: route.reason,
      };

    } catch (execErr: any) {
      await this.recordFailure(requestId, req, startTime, 'EXECUTION_EXCEPTION', execErr.message);
      return {
        success: false,
        source: 'FAILED',
        modelIdentifier: modelId || 'none',
        durationMs: Date.now() - startTime,
        error: execErr.message || 'Execution failed',
        requestId,
        routeReason: route.reason,
      };
    }
  }

  private static async recordFailure(
    requestId: string,
    req: RouterRequest,
    startTime: number,
    errorCategory: string,
    errorMsg: string,
    cloudResponseObserved = false,
  ): Promise<void> {
    const completionTime = Date.now();
    const requestedMode = req.mode || TASK_REGISTRY[req.taskType]?.defaultMode || 'LOCAL_ONLY';
    const privacyRoute = classifyPrivacyRoute({ input: req.input, approvedExcerpts: req.contextCapsule?.selectedExcerpts, purpose: req.contextCapsule?.purpose }, req.taskType);
    const capsulePayload = cloudResponseObserved && req.contextCapsule ? JSON.stringify({
      task: req.taskType,
      purpose: req.contextCapsule.purpose,
      approvedExcerpts: req.taskType === 'SECOND_OPINION'
        ? req.contextCapsule.selectedExcerpts.map((quote, index) => ({ noteId: req.contextCapsule!.selectedMemoryIds[index], quote }))
        : req.contextCapsule.selectedExcerpts,
    }) : '';
    await AuditLogger.logEvent({
      requestId,
      taskType: req.taskType,
      provider: requestedMode === 'CLOUD_AFTER_APPROVAL' || req.taskType === 'SYNTHESIZE_MEMORIES'
        ? 'FIREBASE_AI_LOGIC'
        : 'LOCAL_RULE_PROCESSOR',
      requestedMode,
      actualSource: cloudResponseObserved ? 'SDK_REPORTED_IN_CLOUD' : 'FAILED',
      modelId: 'none',
      relatedMemoryIds: req.relatedMemoryIds || [],
      contextDigest: req.contextCapsule?.payloadDigest,
      startTime,
      completionTime,
      durationMs: completionTime - startTime,
      status: 'FAILED',
      errorCategory: `${errorCategory}: ${errorMsg}`,
      routeReason: privacyRoute.reason,
      ...(cloudResponseObserved && req.contextCapsule ? {
        capsuleExcerptCount: req.contextCapsule.selectedExcerpts.length,
        capsulePayloadBytes: new TextEncoder().encode(capsulePayload).byteLength,
      } : {}),
    });
  }
}
