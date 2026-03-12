#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

const REDACTED = "[REDACTED]";
const COMMANDS = new Set(["create", "update", "deactivate"]);
const OBJECT_KEYS = new Set(["config", "secrets"]);
const SENSITIVE_KEY_PATTERN = /(secret|token|password|authorization|api[_-]?key|private[_-]?key|phone_number_id)/i;

function printHelp() {
  process.stdout.write(`Safe tenant admin helper for internal operators.

Usage:
  node scripts/admin/manage-tenant.js <command> [options]

Commands:
  create      Create a tenant from a checked-in JSON payload file
  update      Fetch the current tenant, deep-merge config/secrets, then send a full PUT
  deactivate  Disable a tenant via DELETE /admin/tenants/:id

Required environment:
  ADMIN_API_BASE_URL   Base URL for the admin API, e.g. http://localhost:3000
  ADMIN_API_KEY        Admin key sent as X-Admin-Key

Options:
  --payload <path>     JSON payload file for create/update
  --tenant-id <id>     Tenant id for update/deactivate
  --dry-run            Print the redacted request preview without mutating the tenant
  --help, -h           Show this help

Examples:
  node scripts/admin/manage-tenant.js create --payload docs/internal/payloads/tenant-golden-path.json
  node scripts/admin/manage-tenant.js update --tenant-id tenant-123 --payload /tmp/tenant-update.json --dry-run
  node scripts/admin/manage-tenant.js deactivate --tenant-id tenant-123

Notes:
  - Update always performs GET /admin/tenants/:id before PUT so nested config/secrets are preserved.
  - Normal output is structured JSON with redacted secrets for operator-safe sharing.
`);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function deepClone(value) {
  if (value === undefined) {
    return undefined;
  }

  return JSON.parse(JSON.stringify(value));
}

function deepMerge(baseValue, patchValue) {
  if (!isPlainObject(baseValue) || !isPlainObject(patchValue)) {
    return deepClone(patchValue === undefined ? baseValue : patchValue);
  }

  const merged = { ...deepClone(baseValue) };
  for (const [key, value] of Object.entries(patchValue)) {
    merged[key] = deepMerge(baseValue ? baseValue[key] : undefined, value);
  }

  return merged;
}

function sanitize(value, context = {}) {
  if (typeof value === "string") {
    if (context.adminKey && value.includes(context.adminKey)) {
      return value.split(context.adminKey).join(REDACTED);
    }

    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitize(item, context));
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const redacted = {};
  for (const [key, childValue] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      redacted[key] = REDACTED;
      continue;
    }

    redacted[key] = sanitize(childValue, context);
  }

  return redacted;
}

function printJson(payload, stream = process.stdout) {
  stream.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function fail({ code, message, action = null, target = null, details = null, context = {} }) {
  printJson(
    sanitize(
      {
        ok: false,
        action,
        target,
        error: {
          code,
          message,
          details,
        },
      },
      context,
    ),
    process.stderr,
  );
  process.exit(1);
}

function parseArgs(argv) {
  const args = [...argv];
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    return { help: true };
  }

  const command = args.shift();
  if (!COMMANDS.has(command)) {
    fail({
      code: "invalid_command",
      message: `Unknown command \"${command}\". Use --help for supported commands.`,
    });
  }

  const options = {
    command,
    dryRun: false,
    payload: null,
    tenantId: null,
  };

  while (args.length > 0) {
    const token = args.shift();

    switch (token) {
      case "--dry-run":
        options.dryRun = true;
        break;
      case "--payload":
        if (args.length === 0) {
          fail({
            code: "missing_input",
            action: command,
            message: "--payload requires a file path.",
          });
        }
        options.payload = args.shift();
        break;
      case "--tenant-id":
        if (args.length === 0) {
          fail({
            code: "missing_input",
            action: command,
            message: "--tenant-id requires a tenant id.",
          });
        }
        options.tenantId = args.shift();
        break;
      default:
        fail({
          code: "invalid_argument",
          action: command,
          message: `Unknown argument \"${token}\". Use --help for usage.`,
        });
    }
  }

  if ((command === "create" || command === "update") && !options.payload) {
    fail({
      code: "missing_input",
      action: command,
      message: `${command} requires --payload <path>.`,
    });
  }

  if ((command === "update" || command === "deactivate") && !options.tenantId) {
    fail({
      code: "missing_input",
      action: command,
      message: `${command} requires --tenant-id <id>.`,
    });
  }

  return options;
}

function getEnv(action, target) {
  const missing = ["ADMIN_API_BASE_URL", "ADMIN_API_KEY"].filter(
    (key) => !process.env[key] || String(process.env[key]).trim().length === 0,
  );

  if (missing.length > 0) {
    fail({
      code: "missing_env",
      action,
      target,
      message: "Required admin environment variables are missing.",
      details: { missing },
    });
  }

  return {
    baseUrl: process.env.ADMIN_API_BASE_URL.replace(/\/+$/, ""),
    adminKey: process.env.ADMIN_API_KEY,
  };
}

function resolvePayloadPath(filePath) {
  return path.resolve(process.cwd(), filePath);
}

function readPayloadFile(filePath, action, context) {
  const resolvedPath = resolvePayloadPath(filePath);
  if (!fs.existsSync(resolvedPath)) {
    fail({
      code: "missing_file",
      action,
      message: "Payload file does not exist.",
      details: { filePath: resolvedPath },
      context,
    });
  }

  let raw;
  try {
    raw = fs.readFileSync(resolvedPath, "utf8");
  } catch (error) {
    fail({
      code: "file_read_failed",
      action,
      message: "Payload file could not be read.",
      details: { filePath: resolvedPath, reason: error.message },
      context,
    });
  }

  try {
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      fail({
        code: "invalid_payload",
        action,
        message: "Payload JSON must decode to an object.",
        details: { filePath: resolvedPath },
        context,
      });
    }

    return {
      filePath: resolvedPath,
      payload: parsed,
    };
  } catch (error) {
    fail({
      code: "invalid_json",
      action,
      message: "Payload file contains invalid JSON.",
      details: { filePath: resolvedPath, reason: error.message },
      context,
    });
  }
}

async function requestJson({ method, baseUrl, adminKey, pathName, body, action, target }) {
  const url = `${baseUrl}${pathName}`;
  let response;

  try {
    response = await fetch(url, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-admin-key": adminKey,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    fail({
      code: "fetch_failed",
      action,
      target,
      message: "Failed to reach the admin API.",
      details: { method, path: pathName, reason: error.message },
      context: { adminKey },
    });
  }

  const responseText = await response.text();
  let responseBody = null;
  if (responseText) {
    try {
      responseBody = JSON.parse(responseText);
    } catch (_error) {
      responseBody = { raw: responseText.slice(0, 1000) };
    }
  }

  if (!response.ok) {
    fail({
      code: "http_error",
      action,
      target,
      message: `Admin API returned HTTP ${response.status}.`,
      details: {
        method,
        path: pathName,
        status: response.status,
        statusText: response.statusText,
        response: responseBody,
      },
      context: { adminKey },
    });
  }

  return responseBody;
}

function buildUpdateBody(existingTenant, patch) {
  const merged = {
    name: patch.name !== undefined ? patch.name : existingTenant.name,
    slug: patch.slug !== undefined ? patch.slug : existingTenant.slug,
    status: patch.status !== undefined ? patch.status : existingTenant.status,
  };

  for (const key of OBJECT_KEYS) {
    merged[key] = deepMerge(existingTenant[key], patch[key]);
  }

  return merged;
}

function createTarget(command, options, payload = null) {
  return {
    tenantId: options.tenantId || null,
    tenantSlug: payload?.slug || null,
    payloadPath: options.payload ? resolvePayloadPath(options.payload) : null,
  };
}

function emitSuccess({ action, dryRun, target, request, response, context }) {
  printJson(
    sanitize(
      {
        ok: true,
        action,
        dryRun,
        target,
        request,
        response,
      },
      context,
    ),
  );
}

async function handleCreate(options, env) {
  const { filePath, payload } = readPayloadFile(options.payload, "create", {
    adminKey: env.adminKey,
  });
  const target = createTarget("create", options, payload);
  const requestPreview = {
    method: "POST",
    path: "/admin/tenants",
    payloadPath: filePath,
    body: payload,
  };

  if (options.dryRun) {
    emitSuccess({
      action: "create",
      dryRun: true,
      target,
      request: requestPreview,
      response: {
        note: "dry-run: no request sent",
      },
      context: { adminKey: env.adminKey },
    });
    return;
  }

  const response = await requestJson({
    method: "POST",
    baseUrl: env.baseUrl,
    adminKey: env.adminKey,
    pathName: "/admin/tenants",
    body: payload,
    action: "create",
    target,
  });

  emitSuccess({
    action: "create",
    dryRun: false,
    target: {
      ...target,
      tenantId: response?.id || target.tenantId,
      tenantSlug: response?.slug || target.tenantSlug,
    },
    request: requestPreview,
    response,
    context: { adminKey: env.adminKey },
  });
}

async function handleUpdate(options, env) {
  const { filePath, payload: patch } = readPayloadFile(options.payload, "update", {
    adminKey: env.adminKey,
  });
  const target = createTarget("update", options, patch);

  const existingTenant = await requestJson({
    method: "GET",
    baseUrl: env.baseUrl,
    adminKey: env.adminKey,
    pathName: `/admin/tenants/${options.tenantId}`,
    action: "update",
    target,
  });

  if (!isPlainObject(existingTenant)) {
    fail({
      code: "merge_error",
      action: "update",
      target,
      message: "Admin API did not return a tenant object for update merge.",
      details: { observedType: typeof existingTenant },
      context: { adminKey: env.adminKey },
    });
  }

  const mergedPayload = buildUpdateBody(existingTenant, patch);
  const requestPreview = {
    method: "PUT",
    path: `/admin/tenants/${options.tenantId}`,
    payloadPath: filePath,
    body: mergedPayload,
  };

  if (options.dryRun) {
    emitSuccess({
      action: "update",
      dryRun: true,
      target: {
        ...target,
        tenantId: options.tenantId,
        tenantSlug: mergedPayload.slug,
      },
      request: requestPreview,
      response: {
        note: "dry-run: fetched current tenant and built a full-object PUT preview",
      },
      context: { adminKey: env.adminKey },
    });
    return;
  }

  const response = await requestJson({
    method: "PUT",
    baseUrl: env.baseUrl,
    adminKey: env.adminKey,
    pathName: `/admin/tenants/${options.tenantId}`,
    body: mergedPayload,
    action: "update",
    target,
  });

  emitSuccess({
    action: "update",
    dryRun: false,
    target: {
      ...target,
      tenantId: options.tenantId,
      tenantSlug: response?.slug || mergedPayload.slug,
    },
    request: requestPreview,
    response,
    context: { adminKey: env.adminKey },
  });
}

async function handleDeactivate(options, env) {
  const target = createTarget("deactivate", options);
  const requestPreview = {
    method: "DELETE",
    path: `/admin/tenants/${options.tenantId}`,
  };

  if (options.dryRun) {
    emitSuccess({
      action: "deactivate",
      dryRun: true,
      target,
      request: requestPreview,
      response: {
        note: "dry-run: no request sent",
      },
      context: { adminKey: env.adminKey },
    });
    return;
  }

  const response = await requestJson({
    method: "DELETE",
    baseUrl: env.baseUrl,
    adminKey: env.adminKey,
    pathName: `/admin/tenants/${options.tenantId}`,
    action: "deactivate",
    target,
  });

  emitSuccess({
    action: "deactivate",
    dryRun: false,
    target: {
      ...target,
      tenantId: options.tenantId,
      tenantSlug: response?.tenant?.slug || null,
    },
    request: requestPreview,
    response,
    context: { adminKey: env.adminKey },
  });
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const target = createTarget(options.command, options);
  const env = getEnv(options.command, target);

  if (options.command === "create") {
    await handleCreate(options, env);
    return;
  }

  if (options.command === "update") {
    await handleUpdate(options, env);
    return;
  }

  await handleDeactivate(options, env);
}

main().catch((error) => {
  fail({
    code: "unexpected_error",
    message: error.message,
    details: { stack: error.stack },
    context: { adminKey: process.env.ADMIN_API_KEY },
  });
});
