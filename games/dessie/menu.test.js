const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const games = require("./games.js");

test("each device game starts fresh, and TV routes preserve the chosen game", () => {
  for (const slug of Object.keys(games.games)) {
    const device = games.route(slug, "device", false);
    const tv = games.route(slug, "tv", true);
    if (slug === "buzzer") {
      assert.equal(device, "../quizshow/");
      assert.equal(tv, "../quizshow/?app=1");
    } else {
      assert.equal(device, games.get(slug).path + "?dessie=1&fresh=1");
      assert.equal(tv, "tv.html?game=" + slug + "&app=1");
    }
  }
  assert.equal(games.route("unknown", "tv", true), null);
  assert.equal(games.get("__proto__"), null);
});

test("phone QR URLs start fresh on first scan and join an explicit room thereafter", () => {
  const first = new URL(games.phoneURL("thirty", "https://example.test/games/tv.html?game=thirty&app=1"));
  assert.equal(first.pathname, "/games/thirty.html");
  assert.equal(first.searchParams.get("fresh"), "1");
  assert.equal(first.searchParams.get("quiet"), "1");
  assert.equal(first.searchParams.has("app"), false);
  assert.equal(first.hash, "");
  const joined = new URL(games.phoneURL("spoofer", "https://example.test/games/tv.html", "ABCDE"));
  assert.equal(joined.pathname, "/games/spoofer.html");
  assert.equal(joined.searchParams.has("fresh"), false);
  assert.equal(joined.searchParams.get("quiet"), "1");
  assert.equal(joined.hash, "#ABCDE");
});

function fixture(search) {
  function element(game) {
    const attrs = game ? { "data-game": game } : {};
    return { attrs, href: "tv.html?game=thirty", textContent: "", setAttribute(key, value) { attrs[key] = value; }, getAttribute(key) { return attrs[key]; } };
  }
  const elements = { "mode-device": element(), "mode-laptop": element(), "mode-tv": element(), "mode-hint": element(), "tv-help-link": element() };
  const links = Object.keys(games.games).map(element);
  const calls = [];
  const context = {
    URLSearchParams, location: { search },
    DessieGames: games,
    DessieHost: { event(event) { calls.push(event); } },
    document: { getElementById(id) { return elements[id]; }, querySelectorAll() { return links; } }
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "menu.js"), "utf8"), context);
  return { elements, links, calls };
}

test("native menu defaults to TV and switching mode rewrites every game link", () => {
  const f = fixture("?app=1");
  assert.equal(f.elements["mode-tv"].attrs["aria-pressed"], "true");
  assert.equal(f.elements["mode-device"].attrs["aria-pressed"], "false");
  assert.equal(f.links.find(link => link.attrs["data-game"] === "thirty").href, "tv.html?game=thirty&app=1");
  assert.equal(f.elements["tv-help-link"].href, "tv.html?game=thirty&app=1");
  assert.equal(f.calls[0].game, "hub");
  f.elements["mode-device"].onclick();
  assert.equal(f.elements["mode-device"].attrs["aria-pressed"], "true");
  assert.equal(f.links.find(link => link.attrs["data-game"] === "thirty").href, "thirty.html?dessie=1&fresh=1");
  f.elements["mode-tv"].onclick();
  assert.equal(f.links.find(link => link.attrs["data-game"] === "spoofer").href, "tv.html?game=spoofer&app=1");
});

test("browser menu defaults to device play without inheriting a native app flag", () => {
  const f = fixture("");
  assert.equal(f.elements["mode-device"].attrs["aria-pressed"], "true");
  f.elements["mode-tv"].onclick();
  assert.equal(f.links.find(link => link.attrs["data-game"] === "quiz").href, "tv.html?game=quiz");
});

test("linked laptops share display rooms while phones keep their private control links", () => {
  const f = fixture("?mode=laptop");
  assert.equal(f.elements["mode-laptop"].attrs["aria-pressed"], "true");
  assert.equal(f.elements["tv-help-link"].href, "laptops.html");
  for (const link of f.links) {
    const slug = link.attrs["data-game"];
    assert.equal(link.href, slug === "buzzer" ? "../quizshow/laptop.html?v=laptop-show-1" : "laptop.html?game=" + slug + "&v=laptop-show-1");
  }
  assert.equal(games.phoneURL("thirty", "https://example.test/games/tv.html", "ABCDE"), "https://example.test/games/thirty.html?dessie=1&quiet=1&v=laptop-show-1#ABCDE");
  f.elements["mode-tv"].onclick();
  assert.equal(f.elements["mode-laptop"].attrs["aria-pressed"], "false");
  assert.equal(f.elements["tv-help-link"].href, "tv.html?game=thirty");
});
