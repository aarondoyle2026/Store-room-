/* Public TV projection: never copy word cards, picks, logs, or describer-only data. */
(function (root, factory) {
  var project = factory();
  if (typeof module === "object" && module.exports) { module.exports = project; }
  else { (root.DessieAdapters = root.DessieAdapters || {}).thirty = project; }
}(typeof window !== "undefined" ? window : this, function () {
  function number(value, fallback) { return typeof value === "number" && isFinite(value) ? value : fallback; }
  function name(value, fallback) { return typeof value === "string" && value ? value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 80) : fallback; }
  var colors = ["#e4776b", "#5ba3d9", "#6fbf9a", "#d9a441", "#9b87d6", "#d08a5a"];
  var characters = ["princess", "knight", "wizard", "dragon", "robot", "astronaut", "classic", "pirate", "unicorn", "cat", "ghost", "leprechaun", "penguin", "fairy"];
  function publicBoard(g, cfg, teams, turn, active) {
    var goal = Math.max(12, Math.min(60, Math.floor(number(cfg.goal, 36))));
    var validSpecial = { double: true, lightning: true, free: true }, specials = [], source = g.specials;
    if (cfg.special !== false) {
      if (source && typeof source === "object") {
        Object.keys(source).forEach(function (key) {
          var position = Number(key);
          if (!(position > 0 && position < goal && Math.floor(position) === position)) { return; }
          var type = source[key];
          if (validSpecial[type] === true) { specials.push({ position: position, type: type }); }
        });
      } else {
        var kinds = ["double", "lightning", "free"], index = 0;
        for (var position = 4; position < goal - 1; position += Math.max(4, Math.round(goal / 9))) { specials.push({ position: position, type: kinds[index++ % 3] }); }
      }
    }
    var pieces = teams.slice(0, 6).map(function (team, index) {
      var position = Math.max(0, Math.min(goal, Math.floor(number(team.pos, 0))));
      return { name: name(team.name, "Team " + (index + 1)), color: typeof team.color === "string" && /^#[0-9a-f]{6}$/i.test(team.color) ? team.color : colors[index],
        character: characters.indexOf(team.char) >= 0 ? team.char : characters[index], position: position,
        effect: cfg.special !== false && validSpecial[team.effect] === true ? team.effect : null };
    });
    var roll = number(g.roll, null);
    var winner = null; pieces.some(function (team, index) { if (team.position >= goal) { winner = index; return true; } return false; });
    return { kind: "thirty", goal: goal, turn: Math.max(0, Math.min(Math.max(0, pieces.length - 1), Math.floor(turn))), die: active && (roll === 0 || roll === 1 || roll === 2) ? roll : null,
      diceEnabled: cfg.die !== false, teams: pieces, specials: specials.sort(function (a, b) { return a.position - b.position; }), winner: winner };
  }
  return function (state) {
    state = state || {};
    var g = state.g || {}, cfg = g.cfg || state.cfg || {}, teams = Array.isArray(g.teams) ? g.teams : (Array.isArray(cfg.teams) ? cfg.teams : []);
    teams = teams.slice(0, 6).map(function (team) { return team && typeof team === "object" && !Array.isArray(team) ? team : {}; });
    var players = teams.map(function (team, index) { return { name: name(team.name, "Team " + (index + 1)), score: number(team.pos, 0) }; });
    var turn = number(g.turn, 0), current = players[turn], live = g.live, active = state.phase === "game";
    var phase = !active ? "lobby" : g.over ? "winner" : live ? (live.stage === "live" ? "turn" : "result") : "ready";
    var cue = phase === "result" ? "timeup" : phase;
    var seconds = number(live && live.time, number(cfg.time, 30));
    var goal = number(cfg.goal, 36), title = "Thirty Seconds Flat", summary;
    if (phase === "lobby") { summary = "Choose teams and decks on your devices. " + seconds + " second turns; first to " + goal + " spaces."; }
    else if (phase === "winner") { summary = "Game complete. Check the final team scores."; }
    else if (phase === "turn") { summary = (current ? current.name : "The active team") + " are playing. Keep giving clues on your devices."; }
    else if (phase === "result") { summary = "Time to check the score and confirm the move on the describer's device."; }
    else { summary = (current ? current.name : "The next team") + " are up next. " + seconds + " second turn."; }
    var turns = teams.map(function (team) { return number(team.turns, 0); }).join(".");
    var end = number(live && live.ends, 0);
    var view = { phase: phase, title: title, summary: summary, players: players, timed: phase === "turn", cue: cue,
      key: ["thirty", number(g.dessieStarted, 0), phase, turn, turns, live ? end : ""].join(":") };
    view.board = publicBoard(g, cfg, teams, turn, active);
    if (phase === "turn" && end > 0) { view.endsAt = end; view.durationSeconds = seconds; }
    return view;
  };
}));
