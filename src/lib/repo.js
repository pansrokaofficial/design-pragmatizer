'use strict';
// Reduces a git remote to host/owner/repo, so ssh and https clones of one repo get the same id.
function normalizeRemote(remote) {
  let s = String(remote).trim();
  const hadProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(s);
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  s = s.replace(/^[^@/]+@/, '');
  // With a protocol, host:123 is a port; without one (scp syntax), host:path separates host and path.
  s = hadProtocol ? s.replace(/^([^/:]+):\d+(?=\/)/, '$1') : s.replace(/^([^/:]+):/, '$1/');
  s = s.replace(/\/+$/, '').replace(/\.git$/i, '');
  const slash = s.indexOf('/');
  return slash < 0 ? s.toLowerCase() : s.slice(0, slash).toLowerCase() + s.slice(slash);
}
if (typeof module !== 'undefined') module.exports = { normalizeRemote };
