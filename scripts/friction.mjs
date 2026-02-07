function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

export function computeFriction(steps, telemetry = null) {
  const events = [];

  for (const s of steps) {
    const dur = s.durationMs ?? 0;
    const errors = s.visibleTexts?.errors || [];
    const retries = s.signals?.retries || 0;
    const stalled = !!s.signals?.stallDetected;
    const churn = !!s.signals?.inputChurn;

    // Slow step
    if (dur > 9000) {
      events.push({ severity: "HIGH", type: "SLOW_STEP", stepNumber: s.stepNumber, description: `Step took ${dur}ms (>9000ms).` });
    } else if (dur > 5000) {
      events.push({ severity: "MED", type: "SLOW_STEP", stepNumber: s.stepNumber, description: `Step took ${dur}ms (>5000ms).` });
    }

    // Retries
    if (retries >= 3) {
      events.push({ severity: "HIGH", type: "RETRY_LOOP", stepNumber: s.stepNumber, description: `Repeated action ${retries+1} times.` });
    } else if (retries >= 2) {
      events.push({ severity: "MED", type: "RETRY_LOOP", stepNumber: s.stepNumber, description: `Repeated action ${retries+1} times.` });
    }

    // Errors
    if (errors.length) {
      events.push({ severity: "MED", type: "ERROR_VISIBLE", stepNumber: s.stepNumber, description: `Visible error(s): ${errors.join(" | ")}` });
    }

    // Stall
    if (stalled) {
      events.push({ severity: "HIGH", type: "STALL", stepNumber: s.stepNumber, description: `No progress after action (possible spinner / blocked state).` });
    }

    // Input churn
    if (churn) {
      events.push({ severity: "MED", type: "INPUT_CHURN", stepNumber: s.stepNumber, description: `User-like input churn detected (fill/clear/refill).` });
    }
  }

  // telemetry-based signals
  if (telemetry) {
    if ((telemetry.consoleErrors || []).length) {
      events.push({ severity: "HIGH", type: "CONSOLE_ERROR", stepNumber: 0, description: `Console errors detected (${telemetry.consoleErrors.length}).` });
    }
    if ((telemetry.failedRequests || []).length) {
      events.push({ severity: "HIGH", type: "FAILED_REQUEST", stepNumber: 0, description: `Failed requests detected (${telemetry.failedRequests.length}).` });
    }
    const slow = (telemetry.slowRequests || []).length;
    if (slow >= 3) {
      events.push({ severity: "HIGH", type: "SLOW_REQUESTS", stepNumber: 0, description: `Multiple slow requests detected (${slow}).` });
    } else if (slow > 0) {
      events.push({ severity: "MED", type: "SLOW_REQUESTS", stepNumber: 0, description: `Slow requests detected (${slow}).` });
    }
  }

  // friction score: start 100, subtract penalties
  let score = 100;
  for (const e of events) {
    if (e.severity === "HIGH") score -= 18;
    if (e.severity === "MED") score -= 10;
    if (e.severity === "LOW") score -= 5;
  }
  score = clamp(score, 0, 100);

  // bottleneck: max duration step
  let maxDur = -1;
  let top = null;
  for (const s of steps) {
    if ((s.durationMs ?? 0) > maxDur) {
      maxDur = s.durationMs ?? 0;
      top = `Step ${s.stepNumber}: ${s.action?.type || "action"} ${(s.action?.selector || "").toString()}`;
    }
  }

  return {
    frictionScore: score,
    events,
    topBottleneckStep: top,
  };
}
