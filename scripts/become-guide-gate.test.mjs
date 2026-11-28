import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  hasUnsentLocalGuideDraft,
  mainSiteApplicationPath,
  shouldHoldGuideForm,
  shouldKeepLandingGuideForm,
} from '../src/lib/becomeGuideGate.ts';

const base = {
  authLoading: false,
  hasUser: true,
  isStatePending: false,
  isStateFetching: false,
  isLeavingGuideForm: false,
};

test('holds the form while auth is still loading', () => {
  assert.equal(shouldHoldGuideForm({ ...base, authLoading: true }), true);
});

test('holds the form on the first load of the application state', () => {
  assert.equal(
    shouldHoldGuideForm({ ...base, isStatePending: true, isStateFetching: true }),
    true
  );
});

test('keeps the form mounted during a background refetch', () => {
  // Regression: a background refetch used to unmount GuideForm and drop unsaved input.
  assert.equal(shouldHoldGuideForm({ ...base, isStateFetching: true }), false);
});

test('holds the form when the application is leaving for the status page', () => {
  assert.equal(shouldHoldGuideForm({ ...base, isLeavingGuideForm: true }), true);
});

test('anonymous visitors see the form without waiting for application state', () => {
  // A disabled query reports pending, but there is no state to wait for without a user.
  assert.equal(shouldHoldGuideForm({ ...base, hasUser: false, isStatePending: true }), false);
});

const draft = (overrides = {}) => ({
  migrationStatus: 'local',
  lastCompletedStep: 0,
  authCheckpointReached: false,
  formData: {},
  ...overrides,
});

test('an empty or already handed-off browser draft does not keep the landing form', () => {
  assert.equal(hasUnsentLocalGuideDraft(null), false);
  assert.equal(hasUnsentLocalGuideDraft(draft()), false);
  assert.equal(hasUnsentLocalGuideDraft(draft({ lastCompletedStep: 3, migrationStatus: 'migrated' })), false);
  assert.equal(hasUnsentLocalGuideDraft(draft({ formData: { name: 'Aki' }, migrationStatus: 'superseded' })), false);
});

test('a browser draft with real input that was never handed off keeps the landing form', () => {
  assert.equal(hasUnsentLocalGuideDraft(draft({ lastCompletedStep: 1 })), true);
  assert.equal(hasUnsentLocalGuideDraft(draft({ authCheckpointReached: true })), true);
  assert.equal(hasUnsentLocalGuideDraft(draft({ formData: { name: '  Aki ' } })), true);
  assert.equal(hasUnsentLocalGuideDraft(draft({ lastCompletedStep: 2, migrationStatus: 'migrating' })), true);
  assert.equal(hasUnsentLocalGuideDraft(draft({ lastCompletedStep: 2, migrationStatus: 'conflict' })), true);
});

test('a signed-in applicant with a server application always goes to the main site', () => {
  assert.equal(
    shouldKeepLandingGuideForm({ hasUser: true, hasServerApplication: true, localDraft: draft({ lastCompletedStep: 3 }) }),
    false
  );
  assert.equal(
    shouldKeepLandingGuideForm({ hasUser: false, hasServerApplication: false, localDraft: draft({ lastCompletedStep: 3 }) }),
    true
  );
  assert.equal(shouldKeepLandingGuideForm({ hasUser: false, hasServerApplication: false, localDraft: null }), false);
});

test('the main-site path keeps attribution, resume intent and language', () => {
  assert.equal(mainSiteApplicationPath('', 'en'), '/become-guide?from=guide-landing&locale=en');
  assert.equal(
    mainSiteApplicationPath('?from=wechat&resume=1&utm=x', 'zh-CN'),
    '/become-guide?from=wechat&resume=1&locale=zh-CN'
  );
  assert.equal(mainSiteApplicationPath('?step=preview', 'en'), '/become-guide?step=preview&from=guide-landing&locale=en');
});
