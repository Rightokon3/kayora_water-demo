/**
 * Demo authentication check.
 *
 * This is a UI-demo stand-in for a real auth API — no network call,
 * no backend, just a check against two hardcoded credential pairs.
 * Swap `attemptDemoLogin` for a real API call later; login.tsx only
 * cares that it returns a boolean (sync today, but written so it's
 * trivial to make async without touching the call site beyond adding
 * `await`).
 *
 * Accepted credentials (per spec):
 *   username: admin            password: 12345678
 *   email:    admin@kayora.com password: 12345678
 */

type DemoCredentialPair = {
  identifier: string;
  password: string;
};

const DEMO_CREDENTIALS: DemoCredentialPair[] = [
  { identifier: "admin", password: "12345678" },
  { identifier: "admin@kayora.com", password: "12345678" },
];

function normalizeIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}

export function attemptDemoLogin(identifier: string, password: string): boolean {
  const normalizedInput = normalizeIdentifier(identifier);

  return DEMO_CREDENTIALS.some(
    (pair) => normalizeIdentifier(pair.identifier) === normalizedInput && pair.password === password
  );
}