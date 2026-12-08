import assert from "node:assert/strict";

const BASE = (process.env.API_BASE || "http://localhost:3001/api/v1").replace(/\/$/, "");

async function req(method, path, { token, body, rawBody, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined || rawBody !== undefined) h["Content-Type"] = "application/json";
  const t0 = Date.now();
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ms = Date.now() - t0;
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, json, ms };
}

async function login(email, password) {
  const r = await req("POST", "/auth/tokens", {
    body: { grantType: "password", email, password },
  });
  assert.equal(r.status, 200, `Login failed for ${email}: ${JSON.stringify(r.json)}`);
  return r.json.accessToken;
}

const results = [];
async function run(id, fn) {
  try {
    const note = await fn();
    results.push({ id, ok: true, note });
    console.log(`PASS ${id}: ${note}`);
  } catch (err) {
    results.push({ id, ok: false, note: err.message });
    console.error(`FAIL ${id}: ${err.message}`);
  }
}

async function main() {
  const adminToken = await login("gv.admin@sis.hust.edu.vn", "GvTest@2026");
  const managerToken = await login("gv.manager@sis.hust.edu.vn", "GvTest@2026");
  const auditorToken = await login("gv.auditor@sis.hust.edu.vn", "GvTest@2026");
  const memberToken = await login("gv.member@sis.hust.edu.vn", "GvTest@2026");

  const managerMe = (await req("GET", "/me", { token: managerToken })).json;
  const rolesList = (await req("GET", "/roles?limit=100", { token: adminToken })).json.data;
  const roleByCode = Object.fromEntries(rolesList.map((r) => [r.code, r]));

  const stamp = Date.now();
  let createdUserId = null;
  let createdEmail = `t06.${stamp}@sis.hust.edu.vn`;

  await run("T01", async () => {
    const r = await req("GET", "/users");
    assert.equal(r.status, 401);
    assert.equal(r.json.error.code, "UNAUTHENTICATED");
    return `401 UNAUTHENTICATED (${r.ms} ms)`;
  });

  await run("T02", async () => {
    const r = await req("GET", "/users", { token: memberToken });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, "FORBIDDEN");
    return `403 FORBIDDEN (${r.ms} ms)`;
  });

  await run("T03", async () => {
    const r = await req("GET", "/users?page=2&limit=3&sort=fullName", { token: auditorToken });
    assert.equal(r.status, 200);
    assert.equal(r.json.meta.page, 2);
    assert.equal(r.json.meta.limit, 3);
    return `200, meta page=2 limit=3 (${r.ms} ms)`;
  });

  await run("T04", async () => {
    const r = await req("GET", "/users?q=nguyen&status=active", { token: auditorToken });
    assert.equal(r.status, 200);
    assert.ok(r.json.data.length >= 1);
    assert.ok(r.json.data.every((u) => u.status === "active"));
    return `200, ${r.json.data.length} matching active users (${r.ms} ms)`;
  });

  await run("T05", async () => {
    const r = await req("GET", "/users?limit=500", { token: auditorToken });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, "INVALID_QUERY_PARAMETER");
    return `400 INVALID_QUERY_PARAMETER (${r.ms} ms)`;
  });

  await run("T06", async () => {
    const r = await req("POST", "/users", {
      token: managerToken,
      body: { email: createdEmail, fullName: "Test User T06", phone: "+84912345999", password: "User@2026" },
    });
    assert.equal(r.status, 201);
    assert.ok(r.headers.get("location"));
    assert.equal("passwordHash" in r.json, false);
    createdUserId = r.json.id;
    return `201 + Location, no passwordHash (${r.ms} ms)`;
  });

  await run("T07", async () => {
    const r = await req("POST", "/users", {
      token: managerToken,
      body: { email: createdEmail, fullName: "Dup User", password: "User@2026" },
    });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, "EMAIL_ALREADY_EXISTS");
    return `409 EMAIL_ALREADY_EXISTS (${r.ms} ms)`;
  });

  await run("T08", async () => {
    const r = await req("POST", "/users", {
      token: managerToken,
      body: { email: `weak.${stamp}@sis.hust.edu.vn`, fullName: "Weak", password: "123" },
    });
    assert.equal(r.status, 400);
    assert.ok(r.json.error.details.some((d) => d.issue === "WEAK_PASSWORD"));
    return `400 WEAK_PASSWORD (${r.ms} ms)`;
  });

  await run("T09", async () => {
    const r = await req("POST", "/users", {
      token: managerToken,
      body: {
        email: `esc.${stamp}@sis.hust.edu.vn`,
        fullName: "Esc User",
        password: "User@2026",
        roleIds: [roleByCode["super-admin"].id],
      },
    });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, "PRIVILEGE_ESCALATION");
    return `403 PRIVILEGE_ESCALATION (${r.ms} ms)`;
  });

  await run("T10", async () => {
    const r = await req("PATCH", `/users/${createdUserId}`, {
      token: managerToken,
      body: { phone: "+84911222333" },
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.phone, "+84911222333");
    assert.equal(r.json.fullName, "Test User T06");
    return `200 partial update (${r.ms} ms)`;
  });

  await run("T11", async () => {
    const r = await req("PATCH", `/users/${createdUserId}`, {
      token: managerToken,
      body: { roles: [] },
    });
    assert.equal(r.status, 400);
    assert.ok(r.json.error.details.some((d) => d.issue === "FIELD_NOT_ALLOWED"));
    return `400 FIELD_NOT_ALLOWED (${r.ms} ms)`;
  });

  await run("T12", async () => {
    const r = await req("PATCH", `/users/${managerMe.id}`, {
      token: managerToken,
      body: { status: "locked" },
    });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, "SELF_ACTION_FORBIDDEN");
    return `403 SELF_ACTION_FORBIDDEN (${r.ms} ms)`;
  });

  await run("T13", async () => {
    const r1 = await req("PUT", `/users/${createdUserId}/roles/${roleByCode["auditor"].id}`, { token: managerToken });
    const r2 = await req("PUT", `/users/${createdUserId}/roles/${roleByCode["auditor"].id}`, { token: managerToken });
    const rolesRes = await req("GET", `/users/${createdUserId}/roles`, { token: managerToken });
    assert.equal(r1.status, 204);
    assert.equal(r2.status, 204);
    const auditorCount = rolesRes.json.data.filter((x) => x.code === "auditor").length;
    assert.equal(auditorCount, 1);
    return `204, 204, no duplicate role (${r1.ms + r2.ms} ms)`;
  });

  await run("T14", async () => {
    const r = await req("PUT", `/users/${createdUserId}/roles/${roleByCode["super-admin"].id}`, { token: managerToken });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, "PRIVILEGE_ESCALATION");
    return `403 PRIVILEGE_ESCALATION (${r.ms} ms)`;
  });

  await run("T15", async () => {
    const emailA = `t15.${stamp}@sis.hust.edu.vn`;
    const c = await req("POST", "/users", {
      token: adminToken,
      body: { email: emailA, fullName: "Temp Manager A", password: "User@2026", roleIds: [roleByCode["user-manager"].id] },
    });
    assert.equal(c.status, 201);
    const tokenA = await login(emailA, "User@2026");
    const rev = await req("DELETE", `/users/${c.json.id}/roles/${roleByCode["user-manager"].id}`, { token: adminToken });
    assert.equal(rev.status, 204);
    const after = await req("GET", "/users", { token: tokenA });
    assert.equal(after.status, 403);
    assert.equal(after.json.error.code, "FORBIDDEN");
    return `403 immediately after revoke (${after.ms} ms)`;
  });

  await run("T16", async () => {
    const r = await req("DELETE", `/users/${createdUserId}`, { token: managerToken });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, "FORBIDDEN");
    return `403 FORBIDDEN (${r.ms} ms)`;
  });

  await run("T17", async () => {
    const del = await req("DELETE", `/users/${createdUserId}`, { token: adminToken });
    assert.equal(del.status, 204);
    const getAfter = await req("GET", `/users/${createdUserId}`, { token: adminToken });
    assert.equal(getAfter.status, 404);
    const loginAfter = await req("POST", "/auth/tokens", {
      body: { grantType: "password", email: createdEmail, password: "User@2026" },
    });
    assert.equal(loginAfter.status, 401);
    return `204 -> GET 404 -> login 401`;
  });

  await run("T18", async () => {
    const r = await req("GET", "/users/abc", { token: adminToken });
    assert.equal(r.status, 404);
    assert.equal(r.json.error.code, "USER_NOT_FOUND");
    return `404 USER_NOT_FOUND (${r.ms} ms)`;
  });

  await run("T19", async () => {
    const r = await req("POST", "/roles", {
      token: adminToken,
      body: { code: "auditor", name: "Dup Auditor", permissions: ["users:read"] },
    });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, "ROLE_CODE_EXISTS");
    return `409 ROLE_CODE_EXISTS (${r.ms} ms)`;
  });

  await run("T20", async () => {
    const r = await req("PUT", `/roles/${roleByCode["member"].id}/permissions`, {
      token: adminToken,
      body: { permissions: ["users:read"] },
    });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, "SYSTEM_ROLE_PROTECTED");
    return `409 SYSTEM_ROLE_PROTECTED (${r.ms} ms)`;
  });

  await run("T21", async () => {
    const r = await req("DELETE", `/roles/${roleByCode["tro-giang"].id}`, { token: adminToken });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, "ROLE_IN_USE");
    return `409 ROLE_IN_USE (${r.ms} ms)`;
  });

  await run("T22", async () => {
    const r = await req("PUT", `/roles/${roleByCode["tro-giang"].id}/permissions`, {
      token: adminToken,
      body: { permissions: ["users:fly"] },
    });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, "PERMISSION_NOT_FOUND");
    return `400 PERMISSION_NOT_FOUND (${r.ms} ms)`;
  });

  await run("T23", async () => {
    const r = await req("GET", "/users", {
      token: memberToken,
      headers: { "X-User-Role": "admin" },
    });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, "FORBIDDEN");
    return `403 FORBIDDEN (X-User-Role ignored, ${r.ms} ms)`;
  });

  await run("T24", async () => {
    const r = await req("POST", "/users", {
      token: managerToken,
      rawBody: '{"email": "broken"',
    });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, "MALFORMED_JSON");
    return `400 MALFORMED_JSON (${r.ms} ms)`;
  });

  const passed = results.filter((x) => x.ok).length;
  console.log(`\nSUMMARY: ${passed}/${results.length} PASSED`);
  if (passed !== results.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
