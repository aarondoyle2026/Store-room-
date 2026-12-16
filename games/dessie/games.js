/* Shared routes and public descriptions for the menu and TV companion. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  else { root.DessieGames = api; }
}(typeof window !== "undefined" ? window : this, function () {
  "use strict";
  var games = {
    buzzer: { name: "Hit the Buzzer!", path: "../quizshow/", short: "Six rounds of TV quiz chaos.", color: "#ffc442" },
    thirty: { name: "Thirty Seconds Flat", path: "thirty.html", short: "Fast clues, frantic guesses.", color: "#ff8b67" },
    forehead: { name: "Forehead Frenzy", path: "forehead.html", short: "Keep the answers off your forehead screen.", color: "#b9a2ff" },
    quiz: { name: "The Big Night Quiz", path: "quiz.html", short: "A proper quiz, with extra commentary.", color: "#8ad9c0" },
    harbour: { name: "Harbour Barons", path: "harbour.html", short: "Property, rent and questionable deals.", color: "#7dc7f2" },
    shower: { name: "Shower of Cards", path: "shower.html", short: "The cards stay private. The laughs don't.", color: "#f5c46b" },
    spoofer: { name: "Spot the Spoofer", path: "spoofer.html", short: "Keep your role and the word to yourself.", color: "#ef8aaa" }
  };
  function get(slug) { return Object.prototype.hasOwnProperty.call(games, slug) ? games[slug] : null; }
  function route(slug, mode, app) {
    var game = get(slug); if (!game) { return null; }
    if (mode === "laptop") { return slug === "buzzer" ? "../quizshow/laptop.html?v=laptop-show-1" : "laptop.html?game=" + slug + "&v=laptop-show-1"; }
    if (slug === "buzzer") { return game.path + (app ? "?app=1" : ""); }
    if (mode === "tv") { return "tv.html?game=" + slug + (app ? "&app=1" : ""); }
    return game.path + "?dessie=1&fresh=1";
  }
  function phoneURL(slug, base, code) {
    var game = get(slug); if (!game || slug === "buzzer") { return null; }
    var url = new URL(game.path, base);
    url.search = "?dessie=1&quiet=1&v=laptop-show-1" + (code ? "" : "&fresh=1");
    url.hash = code || ""; return url.href;
  }
  return { games: games, get: get, route: route, phoneURL: phoneURL };
}));
