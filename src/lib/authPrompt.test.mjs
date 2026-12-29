import assert from "node:assert/strict";
import test from "node:test";

// A fresh module per call stands in for a new tab: module state is gone, the cookie jar is not.
let n = 0;
const newTab = () => import(`./authPrompt.js?tab=${n++}`);

// A cookie jar that honours max-age against the mocked clock.
function cookieJar({ refuses = false } = {}) {
  let expires = 0;
  globalThis.document = {
    get cookie() {
      return Date.now() < expires ? "other=1; th_auth_prompted=1" : "other=1";
    },
    set cookie(value) {
      if (!refuses) expires = Date.now() + Number(/max-age=(\d+)/.exec(value)[1]) * 1000;
    },
  };
}

for (const refuses of [false, true]) {
  test(`asks once, stays quiet, then may ask again (cookies ${refuses ? "refused" : "on"})`, async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
    cookieJar({ refuses });
    const tab = await newTab();
    const quiet = tab.QUIET_MINUTES * 60 * 1000;

    assert.equal(tab.hasPrompted(), false);
    tab.markPrompted();
    t.mock.timers.tick(quiet - 1);
    assert.equal(tab.hasPrompted(), true);
    if (!refuses) assert.equal((await newTab()).hasPrompted(), true, "other tabs are quiet too");

    t.mock.timers.tick(1);
    assert.equal(tab.hasPrompted(), false);
    assert.equal((await newTab()).hasPrompted(), false);
    delete globalThis.document;
  });
}
