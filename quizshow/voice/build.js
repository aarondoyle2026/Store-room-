/* Records Seanie's lines with ElevenLabs. Run by the "Build Seanie voice" GitHub job.
   Needs ELEVENLABS_API_KEY (secret). Voice/model default to config.json; environment variables may override them. Only new or changed lines are recorded. */
var fs = require("fs"), path = require("path");
/* Sum MPEG audio frames, skipping ID3 tags. Returns null for a malformed or unsupported MP3. */
function mp3Duration(audio) {
  var offset = 0, frames = 0, seconds = 0;
  if (!Buffer.isBuffer(audio)) { audio = Buffer.from(audio); }
  while (offset + 10 <= audio.length && audio.toString("ascii", offset, offset + 3) === "ID3") {
    var size = ((audio[offset + 6] & 127) << 21) | ((audio[offset + 7] & 127) << 14) | ((audio[offset + 8] & 127) << 7) | (audio[offset + 9] & 127);
    offset += 10 + size + ((audio[offset + 5] & 16) ? 10 : 0);
  }
  var v1 = {
    3: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
  };
  var v2 = {
    3: [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    1: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
  };
  while (offset + 4 <= audio.length) {
    var a = audio[offset], b = audio[offset + 1], c = audio[offset + 2];
    var version = (b >> 3) & 3, layer = (b >> 1) & 3, rateIndex = (c >> 2) & 3, bitIndex = c >> 4;
    if (a !== 255 || (b & 224) !== 224 || version === 1 || layer === 0 || rateIndex === 3 || bitIndex === 0 || bitIndex === 15) {
      if (frames) { break; }
      offset++; continue;
    }
    var rate = [44100, 48000, 32000][rateIndex] / (version === 3 ? 1 : (version === 2 ? 2 : 4));
    var bitrate = (version === 3 ? v1 : v2)[layer][bitIndex] * 1000, padding = (c >> 1) & 1;
    var samples = layer === 3 ? 384 : (layer === 2 || version === 3 ? 1152 : 576);
    var length = layer === 3 ? (Math.floor(12 * bitrate / rate) + padding) * 4 : Math.floor((layer === 1 && version !== 3 ? 72 : 144) * bitrate / rate) + padding;
    if (length < 4 || offset + length > audio.length) { break; }
    seconds += samples / rate; frames++; offset += length;
  }
  return frames >= 2 && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}
function build() {
var DIR = __dirname, KEY = process.env.ELEVENLABS_API_KEY;
var DRY = process.argv.indexOf("--dry") >= 0, catalog;
try { catalog = require("./catalog").load(); }
catch (e) { console.error(e.message); process.exit(1); }
var VOICE = catalog.voice, MODEL = catalog.model, items = catalog.items;
var chars = items.reduce(function (a, x) { return a + x.say.length; }, 0);
console.log(items.length + " lines, " + chars + " characters in total");
if (DRY) { items.forEach(function (x) { console.log("- " + x.say); }); process.exit(0); }
function missingConfiguration() {
  fs.writeSync(2, "Seanie has not been configured. Add the ELEVENLABS_API_KEY repository Actions secret. Set the voice and model in voice/config.json, then run Build Seanie voice again.\n");
}
if (!VOICE) {
  missingConfiguration();
  process.exit(1);
}
function fileFor(x) { return x.file; }
function requestFor(x) {
  var request = { text: x.say, model_id: MODEL };
  // v3/v4 use performance tags. Keep the approved audition defaults instead of v2-only controls.
  if (!/^eleven_v[34]$/.test(MODEL)) {
    request.voice_settings = { stability: 0.4, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true, speed: 1.05 };
  }
  return request;
}
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
(async function () {
  var manifestPath = path.join(DIR, "manifest.json"), previous = null;
  if (fs.existsSync(manifestPath)) { previous = JSON.parse(fs.readFileSync(manifestPath, "utf8")); }
  var todo = items.filter(function (x) { return !fs.existsSync(path.join(DIR, fileFor(x))); }), used = 0, n = 0, failed = false, fatal = false;
  // Imported plugin recordings can be verified and published without an API key.
  if (!KEY && todo.length) { missingConfiguration(); process.exitCode = 1; return; }
  console.log(todo.length + " new lines to record (" + todo.reduce(function (a, x) { return a + x.say.length; }, 0) + " characters)");
  for (var i = 0; i < todo.length && !fatal; i++) {
    var x = todo[i], ok = false;
    for (var tryN = 0; tryN < 3 && !ok; tryN++) {
      try {
        var res = await fetch("https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(VOICE) + "?output_format=" + encodeURIComponent(catalog.outputFormat), {
          method: "POST", headers: { "xi-api-key": KEY, "Content-Type": "application/json", "Accept": "audio/mpeg" },
          signal: AbortSignal.timeout(60000),
          body: JSON.stringify(requestFor(x))
        });
        if (res.ok) {
          var audio = Buffer.from(await res.arrayBuffer());
          if (!audio.length) { throw new Error("ElevenLabs returned an empty recording"); }
          if (!mp3Duration(audio)) { throw new Error("ElevenLabs returned a recording without readable MP3 frames"); }
          fs.writeFileSync(path.join(DIR, fileFor(x)), audio); ok = true; n++; used += x.say.length;
        } else {
          var body = await res.text(); console.error("ElevenLabs said " + res.status + " for: " + x.say + "\n  " + body.slice(0, 300));
          fatal = /quota|credits/i.test(body) || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429);
          if (fatal) { console.error("Check your API key, voice access and remaining ElevenLabs credits before running again."); break; }
        }
      } catch (e) {
        console.error("Could not record this line: " + e.message);
      }
      if (!ok && tryN < 2) { await sleep(2000 * (tryN + 1)); }
    }
    if (!ok) { failed = true; fatal = true; console.error("Recording stopped. Completed clips are kept for the next run."); }
    await sleep(350);
  }
  var clips = {}, keep = {}, durations = {};
  items.forEach(function (x) { var f = fileFor(x); if (fs.existsSync(path.join(DIR, f))) { clips[x.t] = f; keep[f] = 1; } });
  var complete = Object.keys(clips).length === items.length;
  var switching = previous && (previous.voice !== VOICE || previous.model !== MODEL);
  if (!switching || complete) {
    /* A failed update keeps any older recording of the same line usable. */
    if (!complete && previous && previous.clips) {
      items.forEach(function (x) { var f = previous.clips[x.t]; if (!clips[x.t] && f && fs.existsSync(path.join(DIR, f))) { clips[x.t] = f; } });
    }
    Object.keys(clips).forEach(function (t) {
      var f = clips[t], duration = previous && previous.durations && previous.durations[f];
      if (!(Number.isFinite(duration) && duration > 0)) { duration = mp3Duration(fs.readFileSync(path.join(DIR, f))); }
      if (duration > 0) { durations[f] = duration; }
    });
    fs.writeFileSync(manifestPath, JSON.stringify({ voice: VOICE, model: MODEL, clips: clips, durations: durations }, null, 1));
  } else {
    console.error("The previous voice remains active until every line for the new voice is ready.");
  }
  if (complete) { fs.readdirSync(DIR).forEach(function (f) { if (/\.mp3$/.test(f) && !keep[f]) { fs.unlinkSync(path.join(DIR, f)); } }); }
  console.log("Recorded " + n + " lines (" + used + " characters). " + Object.keys(clips).length + " of " + items.length + " lines now have Seanie's voice.");
  if (failed || !complete) { process.exitCode = 1; }
})().catch(function (e) { console.error("Voice build failed: " + e.message); process.exitCode = 1; });

}
module.exports = { mp3Duration: mp3Duration, build: build };
if (require.main === module) { build(); }
