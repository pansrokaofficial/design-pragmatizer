'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeRemote } = require('../src/lib/repo.js');

test('ssh and https forms of a remote normalize to host/owner/repo', () => {
  const want = 'github.com/Acme/Design-App';
  for (const remote of [
    'git@github.com:Acme/Design-App.git',
    'https://github.com/Acme/Design-App.git',
    'https://github.com/Acme/Design-App',
    'https://user:token@GitHub.com/Acme/Design-App.git',
    'ssh://git@github.com/Acme/Design-App.git',
    'git+ssh://git@github.com/Acme/Design-App/',
    '  http://GITHUB.COM/Acme/Design-App.git\n',
  ]) {
    assert.equal(normalizeRemote(remote), want, remote);
  }
});

test('owner and repo keep their case; other hosts work too', () => {
  assert.equal(normalizeRemote('git@gitlab.example.com:group/sub/App.git'), 'gitlab.example.com/group/sub/App');
  assert.notEqual(normalizeRemote('git@github.com:acme/app.git'), normalizeRemote('git@github.com:acme/other.git'));
});
