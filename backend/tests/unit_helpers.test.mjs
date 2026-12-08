import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  detail,
  notAllowedFields,
  isObjectId,
  parsePaging,
  parseSort,
  escapeRegex,
  pageMeta,
  userView,
} = require("../utils/http");
const { missingPermissions } = require("../utils/rbac");

test("escapeRegex() escapes all regex metacharacters safely", () => {
  const escaped = escapeRegex("(((.*+?^${}|[]\\");
  assert.doesNotThrow(() => new RegExp(escaped, "i"));
  assert.equal(new RegExp(escaped).test("(((.*+?^${}|[]\\"), true);
});

test("isObjectId() accepts valid 24-hex ObjectId and rejects invalid strings", () => {
  assert.equal(isObjectId("6717a1c2e4b0a1b2c3d4e5f6"), true);
  assert.equal(isObjectId("abc"), false);
  assert.equal(isObjectId("123456789012"), false);
  assert.equal(isObjectId(null), false);
});

test("notAllowedFields() detects fields outside allow-list", () => {
  const errs = notAllowedFields(
    { fullName: "A", roles: ["super-admin"], passwordHash: "x" },
    ["fullName", "phone", "email", "status"]
  );
  assert.equal(errs.length, 2);
  assert.deepEqual(
    errs.map((e) => e.field),
    ["roles", "passwordHash"]
  );
  assert.ok(errs.every((e) => e.issue === "FIELD_NOT_ALLOWED"));
});

test("parsePaging() validates page and limit boundaries", () => {
  const d1 = [];
  assert.deepEqual(parsePaging({ page: "2", limit: "10" }, d1), { page: 2, limit: 10 });
  assert.equal(d1.length, 0);

  const d2 = [];
  parsePaging({ page: "0", limit: "500" }, d2);
  assert.equal(d2.length, 2);
  assert.equal(d2[0].field, "page");
  assert.equal(d2[1].field, "limit");
});

test("parseSort() parses allowed fields and flags disallowed fields", () => {
  const details = [];
  const sort = parseSort("-createdAt,fullName,secret", ["createdAt", "fullName"], details);
  assert.deepEqual(sort, { createdAt: -1, fullName: 1 });
  assert.equal(details.length, 1);
  assert.equal(details[0].issue, "FIELD_NOT_SORTABLE");
});

test("pageMeta() computes totalPages >= 1", () => {
  assert.deepEqual(pageMeta(1, 10, 0), { page: 1, limit: 10, totalItems: 0, totalPages: 1 });
  assert.deepEqual(pageMeta(2, 3, 10), { page: 2, limit: 3, totalItems: 10, totalPages: 4 });
});

test("userView() strips passwordHash, _id, __v and maps roles", () => {
  const view = userView({
    _id: "6717a1c2e4b0a1b2c3d4e5f6",
    __v: 0,
    email: "hieu.lc2416200@sis.hust.edu.vn",
    fullName: "Lý Công Hiếu",
    phone: "+84912345600",
    passwordHash: "$2a$10$secret",
    status: "active",
    roles: [{ _id: "6717a1c2e4b0a1b2c3d4e001", code: "super-admin", name: "Super Admin" }],
    lastLoginAt: null,
    createdAt: "2026-12-08T00:00:00.000Z",
    updatedAt: "2026-12-08T00:00:00.000Z",
  });
  assert.equal(view.id, "6717a1c2e4b0a1b2c3d4e5f6");
  assert.equal("passwordHash" in view, false);
  assert.equal("_id" in view, false);
  assert.equal("__v" in view, false);
  assert.equal(view.roles.length, 1);
});

test("missingPermissions() returns permissions the caller lacks", () => {
  const myPerms = new Set(["users:read", "users:create", "roles:assign"]);
  const missing = missingPermissions(
    ["users:read", "users:delete", "roles:delete", "users:delete"],
    myPerms
  );
  assert.deepEqual(missing, ["users:delete", "roles:delete"]);
});

test("detail() formats validation detail object", () => {
  assert.deepEqual(detail("email", "REQUIRED", "Thiếu email"), {
    field: "email",
    issue: "REQUIRED",
    message: "Thiếu email",
  });
});
