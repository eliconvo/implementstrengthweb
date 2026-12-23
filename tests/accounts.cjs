const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const rows = new Map();
let offline = false;
(async function run() {
  const browser = await chromium.launch({channel:"chrome"});
  try {
    const page = await browser.newPage({viewport:{width:375,height:820}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", e => {console.error(e);errors.push(e)});
    page.on("dialog", d => d.accept(d.type==="prompt" ? (d.message.includes("relay")?"Relay":"40") : undefined));
    await page.route("https://*.supabase.co/**", async route => {
      const req = route.request(), url = new URL(req.url());
      const reply = json => route.fulfill({json});
      if (offline) return route.abort();
      if (url.pathname.endsWith("/token")) {
        const {email} = req.postDataJSON();
        return reply({access_token:"test",refresh_token:"refresh",expires_in:3600,token_type:"bearer",user:{id:email,email}});
      }
      if (url.pathname.endsWith("/logout")) return reply({});
      if (!url.pathname.endsWith("/training_logs")) return route.abort();
      const id = url.searchParams.get("user_id")?.slice(3);
      if (req.method()==="GET") return reply(rows.has(id)?[rows.get(id)]:[]);
      const data = req.postDataJSON();
      if (req.method()==="PATCH" && rows.get(id).revision!==url.searchParams.get("revision").slice(3)) return reply([]);
      rows.set(id || data.user_id,data);
      return reply([{revision:data.revision}]);
    });
    const click = label => page.getByText(label,{exact:true}).first().click();
    const fill = (name,value) => page.fill('[name='+name+']',value);
    const select = (name,label) => page.selectOption('[name='+name+']',{label});
    const saved = () => page.waitForFunction(()=>ready && !dirty() && !syncing);
    const login = async email => {
      await fill("email",email);
      await fill("password","example-only");
      await click("Sign in");
      await saved();
    };
    await page.goto("http://127.0.0.1:8080/");
    await page.evaluate(async()=> {
      await navigator.serviceWorker.ready;
      db.profile.displayName="Legacy";
      localStorage.setItem(key,JSON.stringify(db));
    });
    await page.reload();
    await click("Open existing browser log");
    await click("Profile");
    await fill("displayName","Device");
    await click("Save profile");
    assert.equal(rows.size,0);
    await click("Sign in to sync");
    await login("first@example.com");
    await click("Profile");
    assert.equal(await page.inputValue('[name=displayName]'),"Device");
    await fill("displayName","Eli");
    await page.check("input[type=checkbox]");
    await click("Save profile");
    await saved();
    await click("Log");
    await click("+ New event");
    await select("implementId","Yoke");
    await select("exerciseId","Carry");
    await fill("weight","180");
    await fill("distance","20");
    await fill("date","2025-12-15");
    await click("Save lift");
    await saved();
    assert.equal(rows.get("first@example.com").snapshot.workoutLogs.length,1);
    offline = true;
    await page.context().setOffline(true);
    await click("Repeat");
    await fill("weight","200");
    await click("Save lift");
    await page.waitForSelector("article");
    await page.reload();
    await page.waitForSelector("article");
    assert.equal(await page.evaluate(()=>logs.length),2);
    offline = false;
    await page.context().setOffline(false);
    await saved();
    await click("History");await click("Edit");await fill("reps","2");await click("Save changes");
    await saved();
    await click("Progress");await select("implementId","Yoke");await select("exerciseId","Carry");
    await page.waitForSelector(".chart");
    await click("Share");
    const download = async (label, pattern) => {
      const result = page.waitForEvent("download");
      await click(label);
      const item = await result;
      assert.match(item.suggestedFilename(),pattern);
      assert.equal(await item.failure(),null);
      if (label === "Save video") {
        const bytes = require("node:fs").readFileSync(await item.path());
        assert(bytes.includes(Buffer.from(item.suggestedFilename().endsWith(".mp4") ? "vide" : "V_VP")));
      }
      if (process.env.STORY_TEST_DIR)
        await item.saveAs(process.env.STORY_TEST_DIR + "/" + item.suggestedFilename());
    };
    assert.match(await page.locator("canvas").getAttribute("aria-label"),/Yoke — Carry: 200 kg .*PERSONAL RECORD.*#ImplementStrength #Strongman/);
    assert.equal(await page.evaluate(()=>storyData(logs[0],"distance").badge),"DISTANCE PR");
    assert.equal(await page.evaluate(()=>storyData(logs[0],"distance").hero),"20 m");
    await download("Save image",/\.png$/);
    if (process.env.STORY_TEST_DIR)
      await page.screenshot({path:process.env.STORY_TEST_DIR+"/preview.png"});
    await page.setInputFiles("#media","public/icon512.png");
    await page.waitForSelector("#download:enabled");
    await click("Clear");
    await page.waitForSelector("#download:enabled");
    await page.setInputFiles("#media","tests/sample.webm");
    await page.waitForFunction(()=>/WEBM|MP4/.test(document.querySelector("#status").textContent),null,{timeout:15000});
    await download("Save video",/\.(mp4|webm)$/);
    await click("Close");
    await click("Profile");
    await click("Sign out");
    await login("second@example.com");
    assert.equal(await page.evaluate(()=>logs.length),0);
    await click("Profile");await click("Sign out");
    await login("first@example.com");
    assert.equal(await page.evaluate(()=>logs.length),2);
    await click("Profile");
    rows.get("first@example.com").revision="other-device";
    await fill("displayName","Changed");
    await click("Save profile");
    await page.locator("#cloud").click();
    assert.equal(await page.inputValue('[name=displayName]'),"Eli");
    const buffer = Buffer.from(JSON.stringify(rows.get("first@example.com").snapshot));
    await click("History");await click("Delete");await saved();
    await click("Profile");
    await page.setInputFiles("#restore",{name:"old.json",mimeType:"application/json",buffer});
    await page.waitForSelector("article");await saved();
    assert.equal(await page.evaluate(()=>logs.length),2);
    for (const width of [375,1280]) {
      await page.setViewportSize({width,height:820});
      for (const label of ["Progress","History","Log","Profile","Home"]) {
        await click(label);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
    }
    assert.deepEqual(errors,[]);
    console.log("PASS");
  } finally {await browser.close()}
})()
