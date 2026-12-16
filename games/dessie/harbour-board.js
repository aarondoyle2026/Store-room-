/* Harbour's public property board. Accepts only the projector view, never room state. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  else { root.DessieHarbourBoard = api; }
}(typeof window !== "undefined" ? window : this, function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  function color(value, fallback) { return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback; }
  function position(index) {
    index = Math.max(0, Math.min(31, Math.floor(Number(index) || 0)));
    if (index <= 8) { return { row: 9, column: 9 - index }; }
    if (index <= 16) { return { row: 17 - index, column: 1 }; }
    if (index <= 24) { return { row: 1, column: index - 15 }; }
    return { row: index - 23, column: 9 };
  }
  function lines(value, width, max) {
    var words = String(value || "").split(/\s+/), out = [], line = "";
    words.forEach(function (word) {
      if (line && (line + " " + word).length > width) { out.push(line); line = word; }
      else { line += (line ? " " : "") + word; }
    });
    if (line) { out.push(line); }
    if (out.length > max) { out = out.slice(0, max); out[max - 1] += "…"; }
    return out;
  }
  function render(view, doc) {
    var board = view && view.board;
    if (!board || board.kind !== "harbour" || !Array.isArray(board.spaces)) { return null; }
    function svg(tag, attrs, value) {
      var el = doc.createElementNS(NS, tag);
      Object.keys(attrs || {}).forEach(function (name) { el.setAttribute(name, String(attrs[name])); });
      if (value !== undefined) { el.textContent = String(value); }
      return el;
    }
    function add(parent, tag, attrs, value) { var el = svg(tag, attrs, value); parent.appendChild(el); return el; }
    var wrapper = doc.createElement("section"); wrapper.className = "hb-stage-shell";
    var surface = svg("svg", { viewBox: "-6 -6 912 912", class: "hb-stage-board", role: "img", "aria-label": "Harbour Barons property board" });
    wrapper.appendChild(surface);
    var players = Array.isArray(board.players) ? board.players.slice(0, 8) : [], turn = players[board.turn];
    add(surface, "title", {}, "Harbour Barons. " + (turn ? turn.name + "'s turn. " : "") + String(board.msg || ""));
    add(surface, "rect", { x: 0, y: 0, width: 900, height: 900, rx: 17, class: "hb-stage-base" });
    add(surface, "rect", { x: 100, y: 100, width: 700, height: 700, class: "hb-stage-sea" });
    add(surface, "path", { d: "M100 640 Q220 595 335 640 T570 640 T800 640 V800 H100Z", class: "hb-stage-wave" });
    add(surface, "path", { d: "M100 675 Q220 630 335 675 T570 675 T800 675", class: "hb-stage-wave-line" });
    board.spaces.slice(0, 32).forEach(function (space) {
      var p = position(space.index), x = (p.column - 1) * 100, y = (p.row - 1) * 100, owner = players[space.owner];
      if (space.owner === null) { owner = null; }
      var cell = add(surface, "g", { class: "hb-stage-space" + (space.mortgaged ? " hb-stage-mortgaged" : ""), "data-space-index": space.index, "data-row": p.row, "data-column": p.column });
      add(cell, "title", {}, String(space.name || "") + (owner ? " · " + owner.name + (space.mortgaged ? " · mortgaged" : space.houses ? " · " + (space.houses === 5 ? "hotel" : space.houses + " cottages") : "") : ""));
      add(cell, "rect", { x: x, y: y, width: 100, height: 100, class: "hb-stage-square" });
      if (space.type === "prop") {
        add(cell, "rect", { x: x + 1, y: y + 1, width: 98, height: 16, fill: color(space.color, "#33505a") });
        var homes = Math.max(0, Math.min(5, Math.floor(Number(space.houses) || 0)));
        if (homes === 5) { add(cell, "text", { x: x + 50, y: y + 14, class: "hb-stage-hotel" }, "HOTEL"); }
        else { for (var h = 0; h < homes; h++) { add(cell, "path", { d: "M" + (x + 12 + h * 19) + " " + (y + 13) + "v-6l6-5 6 5v6Z", class: "hb-stage-house" }); } }
      } else {
        var icons = { go: "⚓", town: "🏛", tax: "€", tide: "≈", jail: "🏝", rest: "🍦", gojail: "🌊", util: space.index === 10 ? "⚙" : "💧", trans: space.index === 13 ? "🚌" : space.index === 21 ? "⛵" : space.index === 28 ? "🛟" : "🚆" };
        add(cell, "text", { x: x + 50, y: y + 30, class: "hb-stage-icon" }, icons[space.type] || "•");
      }
      lines(space.label || space.name, 12, 3).forEach(function (line, i) { add(cell, "text", { x: x + 50, y: y + 42 + i * 16, class: "hb-stage-label" }, line); });
      if (space.price) { add(cell, "text", { x: x + 50, y: y + 91, class: "hb-stage-price" }, "€" + space.price); }
      if (owner) { add(cell, "rect", { x: x + 3, y: y + 95, width: 94, height: 5, fill: color(owner.color, "#9ec5c8"), "data-owner": space.owner }); }
      if (space.mortgaged) { add(cell, "path", { d: "M" + (x + 7) + " " + (y + 23) + "l86 58", class: "hb-stage-mortgage-line" }); }
    });
    var center = add(surface, "g", { class: "hb-stage-center" });
    add(center, "text", { x: 450, y: 230, class: "hb-stage-anchor" }, "⚓");
    add(center, "text", { x: 450, y: 295, class: "hb-stage-logo" }, "HARBOUR");
    add(center, "text", { x: 450, y: 355, class: "hb-stage-logo hb-stage-logo-accent" }, "BARONS");
    add(center, "text", { x: 450, y: 390, class: "hb-stage-subtitle" }, "SKERRIES · CO. DUBLIN");
    var pipMap = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
    (Array.isArray(board.dice) ? board.dice : [null, null]).slice(0, 2).forEach(function (value, index) {
      var x = 363 + index * 100, die = add(center, "g", { class: "hb-stage-die", "aria-label": "Die " + (index + 1) + ": " + (value || "not rolled") });
      add(die, "rect", { x: x, y: 425, width: 76, height: 76, rx: 14 });
      if (pipMap[value]) { pipMap[value].forEach(function (pip) { add(die, "circle", { cx: x + 19 + (pip % 3) * 19, cy: 444 + Math.floor(pip / 3) * 19, r: 5.5 }); }); }
      else { add(die, "text", { x: x + 38, y: 475 }, "—"); }
    });
    add(center, "text", { x: 450, y: 553, class: "hb-stage-turn", fill: turn ? color(turn.color, "#f4ead6") : "#f4ead6" }, turn ? turn.name + "'s turn" : "Welcome to the harbour");
    lines(board.msg || view.summary, 43, 3).forEach(function (line, index) { add(center, "text", { x: 450, y: 590 + index * 26, class: "hb-stage-prompt" }, line); });
    players.forEach(function (player, index) {
      var legendX = 200 + (index % 3) * 185, legendY = 715 + Math.floor(index / 3) * 29;
      add(center, "circle", { cx: legendX, cy: legendY - 5, r: 7, fill: color(player.color, "#9ec5c8") });
      add(center, "text", { x: legendX + 15, y: legendY, class: "hb-stage-player" }, String(player.name || "Player").slice(0, 16) + (player.out ? " · out" : ""));
      var p = position(player.position), same = players.filter(function (other) { return other.position === player.position; }), slot = same.indexOf(player), angle = slot / same.length * Math.PI * 2;
      var x = (p.column - 1) * 100 + 50 + (same.length > 1 ? Math.cos(angle) * 21 : 0), y = (p.row - 1) * 100 + 72 + (same.length > 1 ? Math.sin(angle) * 15 : 0);
      var token = add(surface, "g", { class: "hb-stage-token" + (index === board.turn ? " hb-stage-active" : "") + (player.out ? " hb-stage-out" : ""), "data-player-index": index, "data-position": player.position, transform: "translate(" + x + " " + y + ")" });
      add(token, "title", {}, String(player.name || "Player") + (player.out ? " · out" : ""));
      add(token, "circle", { r: 15, fill: color(player.color, "#9ec5c8") });
      add(token, "text", { y: 5 }, String(player.name || "?").slice(0, 1).toUpperCase());
    });
    return wrapper;
  }
  return { render: render, position: position };
}));
