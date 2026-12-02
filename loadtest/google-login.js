/**
 * One-time step: the web app needs a signed-in Google account (deployment access "ANYONE").
 * Opens a visible browser at the sandbox; sign in with any Google account, wait until the app's login
 * screen appears, then this saves the browser session to auth.json for run.js. auth.json is a login
 * session: keep it private (it is git-ignored) and delete it after the load test.
 */
const path = require("path");
const { chromium } = require("playwright");
const SANDBOX_URL = "https://script.google.com/macros/s/AKfycbw73bDlEYE2z5yYdll6MzvQEILoSG37mUhTx4opK4AOGvNbQageWJ_2_jI3Smo5G63g/exec";

(async () => {
  let browser;
  try { browser = await chromium.launch({ headless: false, channel: "chrome" }); } // the installed Chrome: Google accepts its sign-in more readily
  catch (e) { browser = await chromium.launch({ headless: false }); }
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(SANDBOX_URL);
  console.log("Sign in with a Google account in the browser window. Waiting up to 5 minutes for the app to load...");
  const until = Date.now() + 5 * 60000;
  while (Date.now() < until) {
    for (const f of page.frames()) {
      try {
        if (await f.evaluate(() => Boolean(window.google && google.script && google.script.run))) {
          await context.storageState({ path: path.join(__dirname, "auth.json") });
          console.log("Saved the session to loadtest/auth.json. You can close the browser.");
          await browser.close();
          return;
        }
      } catch (e) {}
    }
    await new Promise(r => setTimeout(r, 1000));
  }
  console.log("Timed out: the app did not load.");
  await browser.close();
})();
