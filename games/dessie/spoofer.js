(function (factory) {
  var project = factory();
  if (typeof module === "object" && module.exports) { module.exports = project; }
  if (typeof window !== "undefined") { window.DessieAdapters = window.DessieAdapters || {}; window.DessieAdapters.spoofer = project; }
})(function () {
  function object(value) { return value && typeof value === "object" ? value : {}; }
  function text(value, limit) { return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, limit || 80) : ""; }
  function number(value) { return typeof value === "number" && isFinite(value) ? value : null; }
  function count(value) { return Math.max(0, Math.floor(number(value) || 0)); }
  return function (state) {
    var game = object(state), allowed = ["lobby", "pass", "peek", "talk", "vote", "verdict"];
    var phase = allowed.indexOf(game.phase) >= 0 ? game.phase : "lobby";
    var all = Array.isArray(game.players) ? game.players : [];
    var players = all.filter(function (player) { return text(object(player).name); }).map(function (player) { return { name: text(player.name), score: number(player.score) }; });
    if (!all.length && Array.isArray(game.names)) { players = game.names.map(function (name, i) { return { name: text(name), score: number(Array.isArray(game.scores) ? game.scores[i] : null) }; }).filter(function (player) { return player.name; }); }
    var summary, cue = "ready", timed = phase === "talk" && (number(game.timer) || 0) > 0;
    if (phase === "lobby") { summary = "Join the room and choose the discussion settings on your devices."; cue = "lobby"; }
    else if (phase === "talk") { summary = "Take turns giving one-word clues, then discuss. Keep the secret word and your card private."; cue = "turn"; }
    else if (phase === "vote") { summary = "Vote on your own devices for who you think is bluffing."; cue = "timeup"; }
    else if (phase === "verdict") { summary = "Check the verdict and any final guess on the players' screens. Scores are shown below."; cue = "result"; }
    else { summary = "Look at your card privately, then hide it before passing the device."; }
    var view = {
      phase: phase, title: "Spot the Spoofer", summary: summary, players: players, timed: timed, cue: cue,
      key: ["spoofer", count(game.dessieStarted), phase, count(game.round), phase === "lobby" ? players.length : ""].join(":")
    };
    if (phase !== "lobby") { view.progress = { label: "Round " + Math.max(1, count(game.round)), current: Math.max(1, count(game.round)), total: null, team: "" }; }
    if (phase === "talk") { view.prompt = "Give a one-word clue. Listen for the bluff."; }
    if (phase === "vote") { view.prompt = "Who is the Spoofer?"; view.cards = players.map(function (player) { return { label: "Vote on your phone", text: player.name }; }); }
    if (phase === "verdict") {
      view.prompt = "The votes are in";
      var resolved = game.stage === "done" || typeof game.guess === "string" && !!game.guess;
      if (resolved) { var result = text(game.result, 1400).replace(/<[^>]*>/g, ""), word = text(game.word, 200); view.result = { title: "Round complete", text: (result || "The round is over.") + (word ? " The word was " + word + "." : "") }; }
    }
    if (timed && number(game.ends) > 0) { view.endsAt = game.ends; view.durationSeconds = game.timer; }
    return view;
  };
});
