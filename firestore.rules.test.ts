/**
 * Security test specification verifying the "Dirty Dozen" adversarial payloads
 * against /users/{userId} in firestore.rules.
 */
import assert from 'node:assert/strict';

export const DIRTY_DOZEN_CASES = [
  { name: '01_unauthenticated_read', path: 'users/alice', op: 'get', auth: null, expect: 'PERMISSION_DENIED' },
  { name: '02_cross_user_read', path: 'users/bob', op: 'get', auth: { uid: 'alice', email_verified: true }, expect: 'PERMISSION_DENIED' },
  { name: '03_collection_list', path: 'users', op: 'list', auth: { uid: 'alice', email_verified: true }, expect: 'PERMISSION_DENIED' },
  { name: '04_unverified_email_create', path: 'users/alice', op: 'create', auth: { uid: 'alice', email_verified: false }, expect: 'PERMISSION_DENIED' },
  { name: '05_identity_spoof_create', path: 'users/alice', op: 'create', auth: { uid: 'alice', email_verified: true }, data: { uid: 'bob' }, expect: 'PERMISSION_DENIED' },
  { name: '06_ghost_field_injection', path: 'users/alice', op: 'create', auth: { uid: 'alice', email_verified: true }, data: { uid: 'alice', role: 'admin' }, expect: 'PERMISSION_DENIED' },
  { name: '07_uid_mutation_update', path: 'users/alice', op: 'update', auth: { uid: 'alice', email_verified: true }, data: { uid: 'bob' }, expect: 'PERMISSION_DENIED' },
  { name: '08_createdAt_tamper_update', path: 'users/alice', op: 'update', auth: { uid: 'alice', email_verified: true }, data: { createdAt: 'tampered' }, expect: 'PERMISSION_DENIED' },
  { name: '09_client_timestamp_spoof', path: 'users/alice', op: 'update', auth: { uid: 'alice', email_verified: true }, data: { updatedAt: '2099-01-01T00:00:00Z' }, expect: 'PERMISSION_DENIED' },
  { name: '10_path_id_poisoning', path: 'users/bad$id', op: 'create', auth: { uid: 'bad$id', email_verified: true }, expect: 'PERMISSION_DENIED' },
  { name: '11_focusNote_overflow', path: 'users/alice', op: 'update', auth: { uid: 'alice', email_verified: true }, data: { focusNote: 'x'.repeat(1001) }, expect: 'PERMISSION_DENIED' },
  { name: '12_type_poisoning_studied', path: 'users/alice', op: 'update', auth: { uid: 'alice', email_verified: true }, data: { studied: 'not-a-list' }, expect: 'PERMISSION_DENIED' },
];

assert.equal(DIRTY_DOZEN_CASES.length, 12);
