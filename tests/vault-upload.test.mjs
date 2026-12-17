import test from "node:test";
import assert from "node:assert/strict";
import { canUploadContent, vaultUploadUrl } from "../lib/vault-upload.mjs";
import { searchHelp } from "../lib/dashboard-help.mjs";

const booking = { id: "booking-test", start: "2026-12-17T21:00:00Z", end: "2026-12-17T22:00:00Z" };
test("vault prompts follow actual booking times and only allow appointment uploads from the start onward", () => {
  const start = Date.parse(booking.start), end = Date.parse(booking.end);
  assert.equal(canUploadContent(undefined, start), false);
  assert.equal(canUploadContent(booking, start - 1, true), false);
  assert.equal(canUploadContent(booking, start), true);
  assert.equal(canUploadContent(booking, start, true), true);
  assert.equal(canUploadContent(booking, end + 86400000, true), true);
  assert.equal(canUploadContent(booking, end - 1), true);
  assert.equal(canUploadContent(booking, end), false);
  assert.equal(canUploadContent(booking, end, true), true);
  assert.equal(canUploadContent({ ...booking, cancelled: true }, start, true), false);
});
test("appointment links match the vault, use the studio day, and distinguish overlapping bookings", async () => {
  const url = await vaultUploadUrl(booking.id, booking.start);
  assert.equal(url, "https://content.smoothstudios.co/#upload=f44a8e26cc9caac17fea3f2e25cbeace59ef3b28e55e967701dc6822ce408834&day=2026-12-17");
  assert.notEqual(url, await vaultUploadUrl("other", booking.start));
  assert.equal(url, await vaultUploadUrl(booking.id, "2026-12-18T01:00:00Z"));
  assert.doesNotMatch(url, /booking-test/);
  for (const role of [true, false]) assert.ok(searchHelp("upload content", role).some(a => a.id === "vault-upload"));
});
