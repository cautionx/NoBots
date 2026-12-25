import test from 'node:test';
import assert from 'node:assert/strict';
import { verify } from '../src/verification/flow.js';
import { attemptKey, createChallenge } from '../src/verification/challenge.js';

const request = { guild: '1', user: '2', panel: '3' };
const submission = { ...request, answer: { id: 'attempt', choice: '1' } };
function fixture() {
  let pending = false;
  const deps = {
    store: {
      settings: async () => ({ panel_id: '3', role_id: '4' }),
      pending: async () => pending,
      remember: async () => { pending = true; return 'pending'; },
      deliver: async (guild, user, panel, add) => {
        assert.deepEqual([guild, user, panel], ['1', '2', '3']);
        assert.equal(pending, true);
        await add('4');
        pending = false;
        return 'done';
      }
    },
    challenges: { start: async () => createChallenge(), check: async () => 'correct' },
    hasRole: async () => false,
    addRole: async role => assert.equal(role, '4')
  };
  return deps;
}

test('private prompt names exactly one of four distinct labelled answers', async () => {
  const result = await verify(request, fixture());
  assert.equal(new Set(result.choices).size, 4);
  assert.ok(result.prompt.includes('“' + result.choices[result.answer] + '”'));
});
test('member, server and panel each isolate the Redis challenge key', () => {
  const keys = [[1,2,3],[2,2,3],[1,1,3],[1,2,4]].map(ids => attemptKey(...ids));
  assert.equal(new Set(keys).size, 4);
});
test('retired panel is rejected before a challenge is created', async () => {
  assert.equal(await verify({ ...request, panel: 'old' }, fixture()), 'stale');
});
test('existing member role bypasses challenge', async () => {
  const deps = fixture();
  deps.hasRole = async () => true;
  assert.equal(await verify(request, deps), 'already');
});
test('cooldown reported without granting', async () => {
  const deps = fixture();
  deps.challenges.start = async () => null;
  assert.equal(await verify(request, deps), 'cooldown');
});
for (const result of ['wrong', 'expired']) {
  test(result + ' answer never records a grant', async () => {
    const deps = fixture();
    deps.challenges.check = async () => result;
    deps.store.remember = assert.fail;
    assert.equal(await verify(submission, deps), result);
  });
}
test('failed role assignment resumes without another challenge', async () => {
  const deps = fixture();
  deps.addRole = async () => { throw new Error('Missing permissions'); };
  await assert.rejects(verify(submission, deps), /Missing permissions/);
  deps.challenges.start = assert.fail;
  deps.addRole = async () => {};
  assert.equal(await verify(request, deps), 'done');
});
test('reconfiguration during an answer prevents role delivery', async () => {
  const deps = fixture();
  deps.store.remember = async () => 'stale';
  deps.store.deliver = assert.fail;
  assert.equal(await verify(submission, deps), 'stale');
});
