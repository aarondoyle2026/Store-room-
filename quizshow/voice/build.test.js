/* Run with: node --test quizshow/voice/build.test.js */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dessie-voice-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "voice"));
  fs.copyFileSync(path.join(__dirname, "build.js"), path.join(root, "voice/build.js"));
  fs.copyFileSync(path.join(__dirname, "catalog.js"), path.join(root, "voice/catalog.js"));
  fs.writeFileSync(path.join(root, "lines.js"), 'var LINES = { test: ["One.", "Two."] };');
  fs.writeFileSync(path.join(root, "voice/spoken.json"), "{}");
  fs.writeFileSync(path.join(root, "runner.js"), `
    const fs = require("node:fs");
    let calls = 0;
    const plan = JSON.parse(process.env.FETCH_PLAN || "[]");
    global.setTimeout = fn => { fn(); return 0; };
    const requests = [];
    global.fetch = async (url, options) => {
      requests.push({ url, body: JSON.parse(options.body) });
      fs.writeFileSync("requests.json", JSON.stringify(requests));
      const step = plan[calls++] || "ok";
      fs.writeFileSync("calls.json", JSON.stringify(calls));
      if (step === "network") throw new Error("connection lost");
      if (step === "ok") {
        const audio = Buffer.alloc(417 * 10);
        for (let i = 0; i < 10; i++) audio.set([255, 251, 144, 0], i * 417);
        return { ok: true, arrayBuffer: async () => audio };
      }
      return { ok: false, status: step.status, text: async () => step.body || "request failed" };
    };
    require("./voice/build.js").build();
  `);
  return root;
}
function run(root, plan = [], overrides = {}) {
  const env = { ...process.env, ELEVENLABS_API_KEY: "test-key", ELEVENLABS_VOICE_ID: "test-voice", ELEVENLABS_MODEL: "eleven_multilingual_v2", FETCH_PLAN: JSON.stringify(plan), ...overrides };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ["runner.js"], {
    cwd: root, encoding: "utf8",
    env
  });
  const callPath = path.join(root, "calls.json");
  result.calls = fs.existsSync(callPath) ? JSON.parse(fs.readFileSync(callPath, "utf8")) : 0;
  if (fs.existsSync(callPath)) fs.unlinkSync(callPath);
  return result;
}
function manifest(root) { return JSON.parse(fs.readFileSync(path.join(root, "voice/manifest.json"), "utf8")); }
function mp3s(root) { return fs.readdirSync(path.join(root, "voice")).filter(f => f.endsWith(".mp3")); }

test("missing configuration fails with the exact repository settings needed", t => {
  const root = fixture(t);
  const result = run(root, [], { ELEVENLABS_API_KEY: "", ELEVENLABS_VOICE_ID: "" });
  assert.equal(result.status, 1);
  assert.equal(result.calls, 0);
  assert.match(result.stderr, /ELEVENLABS_API_KEY repository Actions secret/);
  assert.match(result.stderr, /voice and model in voice\/config\.json/);
  assert.equal(fs.existsSync(path.join(root, "voice/manifest.json")), false);
});

test("unchanged lines reuse clips and only a changed line is recorded", t => {
  const root = fixture(t);
  assert.equal(run(root).status, 0);
  assert.equal(Object.keys(manifest(root).clips).length, 9);
  assert.equal(run(root).calls, 0);
  fs.writeFileSync(path.join(root, "lines.js"), 'var LINES = { test: ["One changed.", "Two."] };');
  const result = run(root);
  assert.equal(result.status, 0);
  assert.equal(result.calls, 1);
  assert.ok(manifest(root).clips["One changed."]);
  assert.equal(mp3s(root).length, 9);
});

for (const status of [401, 402, 403]) {
  test(`HTTP ${status} stops after the first request and reports failure`, t => {
    const root = fixture(t);
    const result = run(root, [{ status }]);
    assert.equal(result.status, 1);
    assert.equal(result.calls, 1);
    assert.equal(Object.keys(manifest(root).clips).length, 0);
  });
}

test("network failure publishes completed clips and the next run resumes", t => {
  const root = fixture(t);
  const result = run(root, ["ok", "network", "network", "network"]);
  assert.equal(result.status, 1);
  assert.equal(result.calls, 4);
  assert.equal(Object.keys(manifest(root).clips).length, 1);
  assert.equal(mp3s(root).length, 1);
  const resumed = run(root);
  assert.equal(resumed.status, 0);
  assert.equal(resumed.calls, 8);
  assert.equal(Object.keys(manifest(root).clips).length, 9);
});

test("a failed spoken-text update keeps the prior recording usable", t => {
  const root = fixture(t);
  assert.equal(run(root).status, 0);
  const oldFile = manifest(root).clips["One."];
  fs.writeFileSync(path.join(root, "voice/spoken.json"), JSON.stringify({ "One.": "A new spoken version." }));
  const result = run(root, [{ status: 401 }]);
  assert.equal(result.status, 1);
  assert.equal(manifest(root).clips["One."], oldFile);
  assert.ok(fs.existsSync(path.join(root, "voice", oldFile)));
  const resumed = run(root);
  assert.equal(resumed.status, 0);
  assert.equal(resumed.calls, 1);
  assert.notEqual(manifest(root).clips["One."], oldFile);
});

test("a failed voice switch keeps the previous manifest and clips until completion", t => {
  const root = fixture(t);
  assert.equal(run(root).status, 0);
  const old = manifest(root), oldFiles = mp3s(root);
  const result = run(root, ["ok", { status: 402, body: "quota exceeded" }], { ELEVENLABS_VOICE_ID: "new-voice" });
  assert.equal(result.status, 1);
  assert.equal(result.calls, 2);
  assert.deepEqual(manifest(root), old);
  for (const f of oldFiles) assert.ok(fs.existsSync(path.join(root, "voice", f)));
  assert.equal(mp3s(root).length, 10);
  const resumed = run(root, [], { ELEVENLABS_VOICE_ID: "new-voice" });
  assert.equal(resumed.status, 0);
  assert.equal(resumed.calls, 8);
  assert.equal(manifest(root).voice, "new-voice");
  assert.equal(mp3s(root).length, 9);
  for (const f of oldFiles) assert.equal(fs.existsSync(path.join(root, "voice", f)), false);
});

test("the selected voice and expressive model persist from config when Actions variables are empty", t => {
  const root = fixture(t);
  fs.copyFileSync(path.join(__dirname, "config.json"), path.join(root, "voice/config.json"));
  const result = run(root, [], { ELEVENLABS_VOICE_ID: "", ELEVENLABS_MODEL: "" });
  assert.equal(result.status, 0);
  assert.equal(manifest(root).voice, JSON.parse(fs.readFileSync(path.join(root, "voice/config.json"), "utf8")).voice);
  assert.equal(manifest(root).model, "eleven_v4");
  const requests = JSON.parse(fs.readFileSync(path.join(root, "requests.json"), "utf8"));
  assert.match(requests[0].body.text, /^\[warmly\] One\./);
  assert.equal(requests[0].body.model_id, "eleven_v4");
  assert.equal(requests[0].body.voice_settings, undefined);
  assert.match(requests[0].url, /output_format=mp3_44100_128$/);
});

test("v2 environment override leaves out performance tags and retains its supported voice settings", t => {
  const root = fixture(t);
  fs.copyFileSync(path.join(__dirname, "config.json"), path.join(root, "voice/config.json"));
  const result = run(root);
  assert.equal(result.status, 0);
  const request = JSON.parse(fs.readFileSync(path.join(root, "requests.json"), "utf8"))[0].body;
  assert.equal(request.text, "One.");
  assert.equal(request.model_id, "eleven_multilingual_v2");
  assert.equal(request.voice_settings.use_speaker_boost, true);
});

test("imported clips from the shared catalog are reused and can publish without an API key", t => {
  const root = fixture(t);
  fs.copyFileSync(path.join(__dirname, "config.json"), path.join(root, "voice/config.json"));
  const catalog = require("./catalog").load({ dir: path.join(root, "voice"), env: {} });
  for (const item of catalog.items) fs.writeFileSync(path.join(root, "voice", item.file), "audio fixture");
  const result = run(root, [], { ELEVENLABS_API_KEY: "", ELEVENLABS_VOICE_ID: "", ELEVENLABS_MODEL: "" });
  assert.equal(result.status, 0);
  assert.equal(result.calls, 0);
  for (const item of catalog.items) assert.equal(manifest(root).clips[item.t], item.file);
});

test("the buzzer catalog keeps all 117 name-free lines and the selected opening performance", () => {
  const catalog = require("./catalog").load({ env: {}, includeParty: false });
  assert.equal(catalog.items.length, 117);
  assert.ok(catalog.items.every(item => !/[{}]/.test(item.say)));
  assert.equal(catalog.items[0].say, "[dramatically] Hello, hello, HELLO and welcome to Hit the Buzzer! [mischievously] I'm your host, Seanie, and no, the hair is not a wig.");
  assert.ok(catalog.items.some(item => item.group === "wrong" && item.say.startsWith("[sarcastic]")));
  assert.ok(catalog.items.some(item => item.group === "round" && item.say.startsWith("[dramatically]")));
});

test("shared party cues extend the catalog without changing any of the original 117 prompts or filenames", () => {
  const load = require("./catalog").load;
  const original = load({ env: {}, includeParty: false }), combined = load({ env: {} });
  assert.deepEqual(combined.items.slice(0, original.items.length), original.items);
  const party = JSON.parse(fs.readFileSync(path.join(__dirname, "../../games/dessie/lines.json"), "utf8"));
  const extra = Object.values(party).flatMap(group => Object.values(group));
  assert.equal(extra.length, 64);
  assert.equal(combined.items.length, 181);
  for (const text of extra) {
    const item = combined.items.find(x => x.t === text);
    assert.ok(item, text);
    assert.equal(item.spoken, text);
    assert.match(item.group, /^party:/);
    assert.ok(!/[{}]/.test(item.say));
  }
});

test("new recordings have durations, cached runs retain them, and removed clips lose their metadata", t => {
  const root = fixture(t);
  assert.equal(run(root).status, 0);
  const first = manifest(root), removedFile = first.clips["One."];
  assert.equal(Object.keys(first.durations).length, 9);
  for (const seconds of Object.values(first.durations)) assert.ok(Math.abs(seconds - 10 * 1152 / 44100) < 0.000001);
  assert.equal(run(root, [], { ELEVENLABS_API_KEY: "" }).status, 0);
  assert.deepEqual(manifest(root).durations, first.durations);
  fs.writeFileSync(path.join(root, "lines.js"), 'var LINES = { test: ["Two."] };');
  assert.equal(run(root, [], { ELEVENLABS_API_KEY: "" }).status, 0);
  const after = manifest(root);
  assert.equal(Object.keys(after.durations).length, 8);
  assert.equal(after.durations[removedFile], undefined);
});

test("an imported clip's measured duration survives a cached build exactly", t => {
  const root = fixture(t);
  fs.copyFileSync(path.join(__dirname, "config.json"), path.join(root, "voice/config.json"));
  const catalog = require("./catalog").load({ dir: path.join(root, "voice"), env: {} });
  const clips = {}, durations = {};
  for (const [index, item] of catalog.items.entries()) {
    fs.writeFileSync(path.join(root, "voice", item.file), "audio fixture");
    clips[item.t] = item.file; durations[item.file] = 2.123456 + index;
  }
  const previous = { voice: catalog.voice, model: catalog.model, clips, durations: { ...durations, "removed.mp3": 100 } };
  fs.writeFileSync(path.join(root, "voice/manifest.json"), JSON.stringify(previous));
  const result = run(root, [], { ELEVENLABS_API_KEY: "", ELEVENLABS_VOICE_ID: "", ELEVENLABS_MODEL: "" });
  assert.equal(result.status, 0);
  assert.equal(result.calls, 0);
  assert.deepEqual(manifest(root).durations, durations);
});

test("the native MP3 parser agrees with ffprobe on 20 real game recordings", t => {
  const probe = spawnSync("ffprobe", ["-version"], { encoding: "utf8" });
  if (probe.error && probe.error.code === "ENOENT") { t.skip("ffprobe is not installed"); return; }
  assert.equal(probe.status, 0);
  const files = fs.readdirSync(__dirname).filter(f => /^[a-f0-9]{16}\.mp3$/.test(f)).sort().slice(0, 20);
  if (!files.length) { t.skip("Real game recordings are not present in this checkout"); return; }
  const { mp3Duration } = require("./build");
  for (const file of files) {
    const actual = mp3Duration(fs.readFileSync(path.join(__dirname, file)));
    const result = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(__dirname, file)], { encoding: "utf8" });
    assert.equal(result.status, 0, file);
    const expected = Number(result.stdout.trim());
    assert.ok(actual > 0 && Math.abs(actual - expected) < 0.1, `${file}: native ${actual}s versus ffprobe ${expected}s`);
  }
  assert.equal(mp3Duration(Buffer.from("invalid MP3")), null);
});
