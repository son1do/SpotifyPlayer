// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { evaluateCredentialHealth } from './credentialHealth';

const NOW = Date.parse('2026-12-13T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

describe('credentialHealth', () => {
  it('reports ok when VMP signature has >30 days left and OAuth is connected', () => {
    const health = evaluateCredentialHealth({
      isPackaged: true,
      vmpMeta: {
        signed: true,
        expiresAt: new Date(NOW + 400 * DAY_MS).toISOString(),
      },
      clientId: 'client-123',
      auth: {
        authenticated: true,
        accessTokenExpiresAt: NOW + 45 * 60_000,
        lastErrorCode: null,
        lastErrorMessage: null,
      },
      nowMs: NOW,
    });

    expect(health.vmp.severity).toBe('ok');
    expect(health.vmp.daysLeft).toBe(400);
    expect(health.auth.severity).toBe('ok');
    expect(health.clientId.severity).toBe('ok');
    expect(health.hasWarning).toBe(false);
    expect(health.hasError).toBe(false);
  });

  it('flags warning when VMP signature has 30 days or fewer remaining', () => {
    const health = evaluateCredentialHealth({
      isPackaged: true,
      vmpMeta: {
        signed: true,
        expiresAt: new Date(NOW + 12 * DAY_MS).toISOString(),
      },
      clientId: 'client-123',
      auth: {
        authenticated: true,
        accessTokenExpiresAt: NOW + 30 * 60_000,
        lastErrorCode: null,
        lastErrorMessage: null,
      },
      nowMs: NOW,
    });

    expect(health.vmp.severity).toBe('warning');
    expect(health.vmp.daysLeft).toBe(12);
    expect(health.hasWarning).toBe(true);
    expect(health.hasError).toBe(false);
  });

  it('flags error when VMP signature is expired', () => {
    const health = evaluateCredentialHealth({
      isPackaged: true,
      vmpMeta: {
        signed: true,
        expiresAt: new Date(NOW - 2 * DAY_MS).toISOString(),
      },
      clientId: 'client-123',
      auth: {
        authenticated: true,
        accessTokenExpiresAt: NOW + 30 * 60_000,
        lastErrorCode: null,
        lastErrorMessage: null,
      },
      nowMs: NOW,
    });

    expect(health.vmp.severity).toBe('error');
    expect(health.vmp.daysLeft).toBe(0);
    expect(health.hasWarning).toBe(true);
    expect(health.hasError).toBe(true);
  });

  it('flags error for invalid_grant and invalid_client auth failures', () => {
    const revoked = evaluateCredentialHealth({
      isPackaged: false,
      vmpMeta: null,
      clientId: 'client-123',
      auth: {
        authenticated: false,
        accessTokenExpiresAt: null,
        lastErrorCode: 'invalid_grant',
        lastErrorMessage: 'revoked',
      },
      nowMs: NOW,
    });
    expect(revoked.vmp.severity).toBe('muted');
    expect(revoked.auth.severity).toBe('error');
    expect(revoked.hasError).toBe(true);

    const badClient = evaluateCredentialHealth({
      isPackaged: true,
      vmpMeta: { signed: false },
      clientId: 'bad-id',
      auth: {
        authenticated: false,
        accessTokenExpiresAt: null,
        lastErrorCode: 'invalid_client',
        lastErrorMessage: 'Client ID が無効です',
      },
      nowMs: NOW,
    });
    expect(badClient.vmp.severity).toBe('muted');
    expect(badClient.clientId.severity).toBe('error');
    expect(badClient.auth.severity).toBe('error');
    expect(badClient.hasError).toBe(true);
  });
});
