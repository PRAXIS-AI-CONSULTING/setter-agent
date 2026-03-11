const RECONCILE_INTERVAL_MS = Number(
  process.env.WORKER_RECONCILE_INTERVAL_MS || 5 * 60 * 1000,
);

function nowIso() {
  return new Date().toISOString();
}

function summarizeError(error) {
  if (!error) return null;
  const message =
    typeof error === "string"
      ? error
      : error.message || "Unknown runtime error";

  return {
    name:
      typeof error === "object" && error?.name ? error.name : "Error",
    message,
    code:
      typeof error === "object" && error?.code ? error.code : null,
    occurred_at: nowIso(),
  };
}

function createWorkerSnapshot() {
  return {
    status: "idle",
    last_started_at: null,
    last_completed_at: null,
    last_success_at: null,
    last_duration_ms: null,
    last_error: null,
    last_tenant_count: 0,
    active_worker_sets: 0,
  };
}

const state = {
  process: {
    pid: process.pid,
    started_at: nowIso(),
    node_env: process.env.NODE_ENV || "development",
  },
  dependencies: {
    redis: {
      status: "unknown",
      checked_at: null,
      reason: null,
    },
    supabase: {
      status: "unknown",
      checked_at: null,
      reason: null,
    },
  },
  workers: {
    bootstrap: createWorkerSnapshot(),
    reconcile: {
      ...createWorkerSnapshot(),
      interval_ms: RECONCILE_INTERVAL_MS,
      timer_active: false,
    },
  },
  ingress: {
    legacy_routes: {
      mode: "disabled",
      tenant_slug: null,
      conflict: false,
      reason: null,
    },
  },
  last_error: null,
};

function recordLastError(scope, error) {
  const summary = summarizeError(error);
  if (!summary) return;
  state.last_error = {
    scope,
    ...summary,
  };
}

function setDependency(name, dependencyState) {
  const checked_at = nowIso();
  const reason = dependencyState?.reason || null;

  state.dependencies[name] = {
    status: dependencyState?.status || "unknown",
    checked_at,
    reason,
  };

  if (state.dependencies[name].status === "down" && reason) {
    recordLastError(`dependency:${name}`, reason);
  }
}

function markWorkerPhaseStart(phase) {
  const current = state.workers[phase] || createWorkerSnapshot();
  state.workers[phase] = {
    ...current,
    status: "running",
    last_started_at: nowIso(),
  };
}

function markWorkerPhaseSuccess(phase, metadata = {}) {
  const current = state.workers[phase] || createWorkerSnapshot();
  const completed_at = nowIso();
  const duration_ms = current.last_started_at
    ? Math.max(Date.now() - Date.parse(current.last_started_at), 0)
    : null;

  state.workers[phase] = {
    ...current,
    status: "up",
    last_completed_at: completed_at,
    last_success_at: completed_at,
    last_duration_ms: duration_ms,
    last_tenant_count: metadata.tenant_count ?? current.last_tenant_count ?? 0,
    active_worker_sets:
      metadata.active_worker_sets ?? current.active_worker_sets ?? 0,
  };
}

function markWorkerPhaseFailure(phase, error, metadata = {}) {
  const current = state.workers[phase] || createWorkerSnapshot();
  const errorSummary = summarizeError(error);

  state.workers[phase] = {
    ...current,
    status: "down",
    last_completed_at: errorSummary?.occurred_at || nowIso(),
    last_error: errorSummary,
    last_tenant_count: metadata.tenant_count ?? current.last_tenant_count ?? 0,
    active_worker_sets:
      metadata.active_worker_sets ?? current.active_worker_sets ?? 0,
  };

  recordLastError(`workers:${phase}`, error);
}

function setReconcileTimerActive(timerActive) {
  state.workers.reconcile = {
    ...state.workers.reconcile,
    timer_active: Boolean(timerActive),
    interval_ms: RECONCILE_INTERVAL_MS,
  };
}

function setLegacyRouteMode({ mode, tenantSlug = null, conflict = false, reason = null }) {
  state.ingress.legacy_routes = {
    mode,
    tenant_slug: tenantSlug,
    conflict,
    reason,
  };
}

function getOverallStatus() {
  const dependenciesHealthy = Object.values(state.dependencies).every(
    (dependency) => dependency.status === "up",
  );
  const workersHealthy = Object.values(state.workers).every(
    (worker) => worker.status !== "down",
  );

  return dependenciesHealthy && workersHealthy ? "ok" : "degraded";
}

function getHealthSnapshot({ uptime }) {
  return {
    status: getOverallStatus(),
    checked_at: nowIso(),
    uptime,
    dependencies: {
      redis: {
        status: state.dependencies.redis.status,
        checked_at: state.dependencies.redis.checked_at,
        ...(state.dependencies.redis.reason
          ? { reason: state.dependencies.redis.reason }
          : {}),
      },
      supabase: {
        status: state.dependencies.supabase.status,
        checked_at: state.dependencies.supabase.checked_at,
        ...(state.dependencies.supabase.reason
          ? { reason: state.dependencies.supabase.reason }
          : {}),
      },
    },
    workers: {
      bootstrap: {
        status: state.workers.bootstrap.status,
        last_completed_at: state.workers.bootstrap.last_completed_at,
      },
      reconcile: {
        status: state.workers.reconcile.status,
        last_completed_at: state.workers.reconcile.last_completed_at,
      },
    },
    ingress: {
      legacy_routes: {
        mode: state.ingress.legacy_routes.mode,
      },
    },
  };
}

function getDiagnosticsSnapshot() {
  return {
    status: getOverallStatus(),
    checked_at: nowIso(),
    uptime: process.uptime(),
    process: {
      ...state.process,
      node_version: process.version,
    },
    dependencies: {
      redis: { ...state.dependencies.redis },
      supabase: { ...state.dependencies.supabase },
    },
    workers: {
      bootstrap: { ...state.workers.bootstrap },
      reconcile: { ...state.workers.reconcile },
    },
    ingress: {
      legacy_routes: { ...state.ingress.legacy_routes },
    },
    last_error: state.last_error ? { ...state.last_error } : null,
  };
}

module.exports = {
  setDependency,
  markWorkerPhaseStart,
  markWorkerPhaseSuccess,
  markWorkerPhaseFailure,
  setReconcileTimerActive,
  setLegacyRouteMode,
  getHealthSnapshot,
  getDiagnosticsSnapshot,
};
