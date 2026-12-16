/* Public TV projection: the shared screen never shows a guessing card, even after the turn. */
(function (root, factory) {
  var project = factory();
  if (typeof module === "object" && module.exports) { module.exports = project; }
  else { (root.DessieAdapters = root.DessieAdapters || {}).forehead = project; }
}(typeof window !== "undefined" ? window : this, function () {
  function number(value, fallback) { return typeof value === "number" && isFinite(value) ? value : fallback; }
  function name(value, fallback) { return typeof value === "string" && value ? value.slice(0, 80) : fallback; }
  return function (state) {
    state = state || {};
    var raw = Array.isArray(state.players) ? state.players : [];
    var players = raw.slice(0, 40).map(function (player, index) { return { name: name(player.name, "Player " + (index + 1)), score: number(player.score, 0) }; });
    var guesser = number(state.guesser, 0), player = players[guesser];
    var phase = state.phase === "play" ? "turn" : state.phase === "ready" ? "ready" : state.phase === "done" ? "result" : "lobby";
    var seconds = number(state.time, 60), summary;
    if (phase === "lobby") { summary = "Choose a pack and join the room on your devices."; }
    else if (phase === "ready") { summary = (player ? player.name : "The next player") + " guesses next. Get ready for " + seconds + " seconds."; }
    else if (phase === "turn") { summary = (player ? player.name : "The current player") + " is guessing. Give clues using your own screens."; }
    else { summary = "Round complete. Check the scores, then choose the next player."; }
    var end = number(state.ends, 0);
    var view = { phase: phase, title: "Forehead Frenzy", summary: summary, players: players, timed: phase === "turn", cue: phase,
      key: ["forehead", number(state.dessieStarted, 0), number(state.round, 0), guesser, phase, phase === "turn" || phase === "result" ? end : ""].join(":") };
    if (phase !== "lobby") { view.prompt = (player ? player.name : "The next player") + (phase === "turn" ? " is guessing" : phase === "ready" ? " is up next" : " has finished the round"); view.progress = { label: "Round " + Math.max(1, number(state.round, 1)), current: Math.max(1, number(state.round, 1)), total: null, team: player ? player.name : "" }; }
    if (phase === "turn" && end > 0) { view.endsAt = end; view.durationSeconds = seconds; }
    return view;
  };
}));
