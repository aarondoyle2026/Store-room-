(function (factory) {
  var project = factory();
  if (typeof module === "object" && module.exports) { module.exports = project; }
  if (typeof window !== "undefined") { window.DessieAdapters = window.DessieAdapters || {}; window.DessieAdapters.harbour = project; }
})(function () {
  function object(value) { return value && typeof value === "object" ? value : {}; }
  function text(value) { return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 80) : ""; }
  function number(value) { return typeof value === "number" && isFinite(value) ? value : null; }
  function count(value) { return Math.max(0, Math.floor(number(value) || 0)); }
  var COLORS = ["#e4776b", "#5ba3d9", "#6fbf9a", "#d9a441", "#9b87d6", "#d08a5a"];
  var GROUPS = ["#33505a", "#8a5a3c", "#62bfe6", "#ff8fab", "#ff9f1c", "#46b25a", "#5b4bd6"];
  // Public square definitions from Harbour Barons' SQ table; no card/deck data.
  var SPACES = [
    ["go", "Set Sail", "Set Sail"],
    ["prop", "Martello Tower", "Martello Tower", 1, 60],
    ["town", "Town Card", "Town Card"],
    ["prop", "Rockabill Lighthouse", "Rockabill", 1, 60],
    ["tax", "Fingal Council Rates", "Council Rates"],
    ["trans", "Skerries Train Station", "Train Station", 0, 200],
    ["prop", "North Beach", "North Beach", 2, 100],
    ["tide", "Tide Card", "Tide Card"],
    ["jail", "Shenick Island", "Shenick Island"],
    ["prop", "South Beach", "South Beach", 2, 100],
    ["util", "The Windmill", "Windmill", 0, 150],
    ["prop", "5 Rock", "5 Rock", 2, 120],
    ["prop", "The Mill", "The Mill", 3, 140],
    ["trans", "The 33", "The 33", 0, 200],
    ["prop", "Strand Street", "Strand St", 3, 140],
    ["prop", "Harbour Road", "Harbour Rd", 3, 160],
    ["rest", "Ice Cream on the Prom", "Ice Cream on the Prom"],
    ["prop", "Bob's Casino", "Bob's Casino", 4, 180],
    ["tide", "Tide Card", "Tide Card"],
    ["prop", "Nealons", "Nealons", 4, 180],
    ["prop", "The Gladstone", "The Glad-stone", 4, 200],
    ["trans", "Island Boat Trips", "Boat Trips", 0, 200],
    ["prop", "The Harbour", "The Harbour", 5, 220],
    ["util", "The Watermill", "Watermill", 0, 150],
    ["gojail", "The Tide's In!", "Tide's In!"],
    ["prop", "Church Street", "Church St", 5, 220],
    ["prop", "Quay Street", "Quay St", 5, 240],
    ["town", "Town Card", "Town Card"],
    ["trans", "Skerries Sailing Club", "Sailing Club", 0, 200],
    ["prop", "Red Island", "Red Island", 6, 300],
    ["prop", "SuperValu", "Super\u00adValu", 6, 320],
    ["prop", "Tennis Court Lane", "Tennis Court Lane", 6, 400]
  ];
  function bounded(value, max) { return Math.min(max, count(value)); }
  function color(value, fallback) { return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback; }
  function board(game, all, turn) {
    var players = all.slice(0, 8).map(function (raw, index) {
      var player = object(raw);
      return { name: text(player.name) || "Player " + (index + 1), color: color(player.color, COLORS[index % COLORS.length]), position: bounded(player.pos, 31), out: player.out === true };
    });
    var own = object(game.own), dice = Array.isArray(game.dice) ? game.dice.slice(0, 2) : [];
    return {
      kind: "harbour",
      spaces: SPACES.map(function (space, index) {
        var deed = object(own[index]), owner = number(deed.o);
        if (!space[4] || owner === null || owner % 1 || owner < 0 || owner >= players.length) { owner = null; }
        return { index: index, name: space[1], label: space[2], type: space[0], color: GROUPS[space[3] || 0], price: space[4] || null,
          owner: owner, houses: owner !== null && space[0] === "prop" ? bounded(deed.h, 5) : 0, mortgaged: owner !== null && deed.m === true };
      }),
      players: players,
      dice: [0, 1].map(function (index) { var value = number(dice[index]); return value !== null && value % 1 === 0 && value >= 1 && value <= 6 ? value : null; }),
      turn: turn < players.length ? turn : -1,
      msg: typeof game.msg === "string" ? game.msg.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 360) : ""
    };
  }
  return function (state) {
    var game = object(state), allowed = ["lobby", "roll", "buy", "debt", "end"];
    var phase = game.over === true ? "over" : allowed.indexOf(game.phase) >= 0 ? game.phase : "lobby";
    var all = Array.isArray(game.players) ? game.players : [], turn = count(game.turn), name = text(object(all[turn]).name);
    var players = all.filter(function (player) { return text(object(player).name); }).map(function (player) { return { name: text(player.name), score: number(player.cash) }; });
    var summary, cue;
    if (phase === "lobby") { summary = "Join the room and choose the game settings on your devices."; cue = "lobby"; }
    else if (phase === "over") { summary = "The game has ended. Cash is shown below; view full property totals on your devices."; cue = "winner"; }
    else {
      var action = phase === "buy" ? "is deciding whether to buy" : phase === "debt" ? "is managing a debt" : phase === "end" ? "has finished this move" : "is ready to roll";
      summary = (name || "The current player") + " " + action + ". Cash is shown below.";
      cue = phase === "end" ? "result" : "turn";
    }
    return {
      phase: phase, title: "Harbour Barons", summary: summary, players: players, timed: false, cue: cue, board: board(game, all, turn),
      key: ["harbour", count(game.dessieStarted), phase, turn, count(game.rollSeq), phase === "lobby" ? players.length : ""].join(":")
    };
  };
});
