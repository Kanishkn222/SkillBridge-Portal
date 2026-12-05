import test from 'node:test';
import assert from 'node:assert/strict';
import { signSessionToken, verifySessionToken } from './auth-crypto';

test('signSessionToken and verifySessionToken preserve demo role and demoCompanyId', () => {
  const token = signSessionToken({
    userId: 42,
    uid: 'demo-student-001',
    email: 'student@skillbridge.edu',
    role: 'recruiter',
    isDemoMode: true,
    demoCompanyId: 3,
  });

  const decoded = verifySessionToken(token);
  assert.ok(decoded);
  assert.equal(decoded.userId, 42);
  assert.equal(decoded.role, 'recruiter');
  assert.equal(decoded.isDemoMode, true);
  assert.equal(decoded.demoCompanyId, 3);
});

test('verifySessionToken rejects tampered tokens', () => {
  const token = signSessionToken({
    userId: 1,
    uid: 'u1',
    email: 'a@b.com',
    role: 'student',
  });
  const tampered = `${token.slice(0, -4)}xxxx`;
  assert.equal(verifySessionToken(tampered), null);
});
