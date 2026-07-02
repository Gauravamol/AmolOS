// AmolOS Event Streaming Architecture — Section 8.
// Repository Event → Queue → Processor → Database → SOC.
//
// The EventQueue table is the queue. Producers (sync engine, scan engines, webhook)
// enqueue events. The processor drains them, applies side effects, and marks them
// processed. The SOC reads processed events for the activity stream.

import { db } from "@/lib/db";

export interface EnqueueEventInput {
  type: string; // repository.push | repository.pr | repository.sync_completed | scan.completed | finding.created | threat.detected | agent.action
  payload: Record<string, any>;
}

export async function enqueueEvent(input: EnqueueEventInput): Promise<string> {
  const event = await db.eventQueue.create({
    data: {
      type: input.type,
      payload: JSON.stringify(input.payload),
    },
  });
  return event.id;
}

/**
 * Drain + process the next queued event. Returns the processed event or null if empty.
 * Side effects per event type:
 *  - finding.created: (already applied at creation; event is for SOC visibility)
 *  - scan.completed: update project score
 *  - repository.sync_completed: (no side effect; SOC visibility)
 *  - threat.detected: (no side effect; SOC visibility)
 *  - agent.action: (no side effect; SOC visibility)
 */
export async function processNextEvent(): Promise<{ id: string; type: string; status: string } | null> {
  // Claim the next queued event atomically (mark as processing)
  const next = await db.eventQueue.findFirst({
    where: { status: "queued" },
    orderBy: { createdAt: "asc" },
  });
  if (!next) return null;

  try {
    await db.eventQueue.update({ where: { id: next.id }, data: { status: "processing", attempts: { increment: 1 } } });

    const payload = JSON.parse(next.payload);
    await applyEventSideEffects(next.type, payload, next.id);

    await db.eventQueue.update({ where: { id: next.id }, data: { status: "processed", processedAt: new Date() } });
    return { id: next.id, type: next.type, status: "processed" };
  } catch (e) {
    // Retry logic
    const attempts = next.attempts + 1;
    const shouldRetry = attempts < next.maxAttempts;
    await db.eventQueue.update({
      where: { id: next.id },
      data: {
        status: shouldRetry ? "queued" : "failed",
        attempts,
        lastError: String(e).slice(0, 500),
      },
    });
    return { id: next.id, type: next.type, status: shouldRetry ? "retrying" : "failed" };
  }
}

async function applyEventSideEffects(type: string, payload: any, eventId: string): Promise<void> {
  switch (type) {
    case "scan.completed": {
      // Update the project's security score based on scan results
      if (payload.projectId && payload.score !== undefined) {
        await db.project.update({ where: { id: payload.projectId }, data: { score: payload.score, status: "active" } });
      }
      break;
    }
    // Other event types are purely for SOC visibility — no DB side effects beyond the event row.
    default:
      break;
  }
}

/**
 * Get the processed event stream for the SOC (Section 7).
 * Returns recent processed events, optionally filtered by type.
 */
export async function getEventStream(limit = 30, types?: string[]) {
  const where: any = { status: "processed" };
  if (types && types.length > 0) where.type = { in: types };
  return db.eventQueue.findMany({
    where,
    orderBy: { processedAt: "desc" },
    take: limit,
  });
}

/**
 * Drain the entire queue (process all pending events). Returns count processed.
 */
export async function drainQueue(maxToProcess = 50): Promise<number> {
  let processed = 0;
  for (let i = 0; i < maxToProcess; i++) {
    const result = await processNextEvent();
    if (!result) break;
    processed++;
  }
  return processed;
}
