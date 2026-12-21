/**
 * Security rules specification tests for HealthPathMatch Request Management.
 * Documents expected ALLOW/DENY behaviors for the 12 adversarial payloads
 * aligned with the 5-stage tracking workflow and archive invariants.
 */
export const SECURITY_TEST_CASES = [
  { id: 'DD-01', name: 'Self-admin escalation on profile create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-02', name: 'Self-admin escalation on profile update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-03', name: 'Unverified admin email spoof', expected: 'PERMISSION_DENIED' },
  { id: 'DD-04', name: 'Cross-user request get', expected: 'PERMISSION_DENIED' },
  { id: 'DD-05', name: 'Blanket list query by unit user', expected: 'PERMISSION_DENIED' },
  { id: 'DD-06', name: 'Unit user transitioning stage or archiving request', expected: 'PERMISSION_DENIED' },
  { id: 'DD-07', name: 'Bypassing initial new status or using legacy approved/pending status on create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-08', name: 'Shadow field injection on request create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-09', name: 'Requester UID spoofing on create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-10', name: 'Tampering with immutable history event', expected: 'PERMISSION_DENIED' },
  { id: 'DD-11', name: 'Mismatched module category or oversized justification', expected: 'PERMISSION_DENIED' },
  { id: 'DD-12', name: 'Archiving a request that is not completed', expected: 'PERMISSION_DENIED' },
] as const;
