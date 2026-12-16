/* The laptop receives only the question currently in play and answers already revealed. */
(function (factory) {
  var project = factory();
  if (typeof module === "object" && module.exports) { module.exports = project; }
  if (typeof window !== "undefined") { window.DessieAdapters = window.DessieAdapters || {}; window.DessieAdapters.quiz = project; }
})(function () {
  function object(value) { return value && typeof value === "object" ? value : {}; }
  function text(value, limit) { return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, limit || 80) : ""; }
  function number(value) { return typeof value === "number" && isFinite(value) ? value : null; }
  function count(value) { return Math.max(0, Math.floor(number(value) || 0)); }
  var categories = { gk: "General Knowledge", hist: "History", places: "Places", people: "Famous People", music: "Musicians", stars: "Film Stars", disney: "Disney Films", simpsons: "The Simpsons", friends: "Friends", bbt: "Big Bang Theory", marvel: "Marvel Films", romcom: "Rom-Coms 90s & 00s", "80s": "The 80s", "90s": "The 90s", "00s": "The 2000s", "10s": "The 2010s", sci: "Science & Nature", sport: "Sport", ireland: "Ireland", food: "Food & Drink", tv: "TV Shows", hp: "Harry Potter", animals: "Animals" };
  function category(question) { return text(question.category) || categories[text(question.deck)] || text(question.deck) || "The Big Night Quiz"; }
  function rows(teams, mode) {
    return (Array.isArray(teams) ? teams : []).filter(function (team) { return text(object(team).name); }).map(function (team) {
      var score = mode === "wheel" ? (Array.isArray(team.wedges) ? team.wedges.length : null) : mode === "board" ? number(team.pos) : number(team.score);
      return { name: text(team.name), score: score };
    });
  }
  function currentQuestion(game, mode, phase) {
    if (mode === "pub") {
      if (phase !== "pubq" && phase !== "mark") { return null; }
      var questions = game.qs, index = number(game.qi);
      if (!Array.isArray(questions) || index === null || index < 0 || index % 1) { return null; }
      return object(questions[index]);
    }
    return phase === "question" || phase === "result" ? object(game.cur) : null;
  }
  return function (state) {
    var room = object(state), game = object(room.g || room), config = object(room.cfg);
    var allowed = ["lobby", "spin", "question", "result", "roundEnd", "pubq", "pubBreak", "mark", "over"];
    var phase = room.phase === "lobby" || !state ? "lobby" : allowed.indexOf(game.phase) >= 0 ? game.phase : "lobby";
    var modes = ["wheel", "board", "score", "pub"], mode = modes.indexOf(game.game) >= 0 ? game.game : modes.indexOf(config.game) >= 0 ? config.game : "wheel";
    var teams = Array.isArray(game.teams) ? game.teams : config.teams, players = rows(teams, mode);
    var turn = count(game.turn), current = object(Array.isArray(teams) ? teams[turn] : null), name = text(current.name);
    var cur = currentQuestion(game, mode, phase), revealed = !!cur && (phase === "result" || phase === "mark" || mode !== "pub" && game.mode === "open" && cur.shown === true);
    var summary, cue = "ready", timed = phase === "question" && !revealed && (number(game.timer) || 0) > 0;
    var metric = mode === "wheel" ? "Slices won are shown below." : mode === "board" ? "Board squares are shown below." : "Team points are shown below.";
    if (phase === "lobby") { summary = "Join a team on your phone. The questions and scores appear here."; cue = "lobby"; }
    else if (phase === "spin") { summary = (name && mode !== "pub" ? name + " is up next. " : "The next round is up. ") + "Watch the screen for the next category. " + metric; cue = "turn"; }
    else if (phase === "question" || phase === "pubq") { summary = revealed ? "The answer is revealed. Confirm the result on your phone." : (phase === "question" && name ? name + " is answering. " : "Every team is answering. ") + "Read the question here and answer on your phone."; cue = "turn"; }
    else if (phase === "mark") { summary = "The answer key is on screen while the host marks the teams' private answer sheets. " + metric; }
    else if (phase === "over") { summary = "The quiz has ended. Final standings are ready. " + metric; cue = game.ended && game.winner == null && !game.tie ? "result" : "winner"; }
    else if (phase === "result") { summary = cur && cur.timeout === true ? "Time's up. Here is the right answer." : "The answer is in. Check the result and the team scores."; cue = cur && cur.timeout === true ? "timeup" : "result"; }
    else { summary = phase === "pubBreak" ? "Round complete. The next topic is coming up." : "Round complete. Check the team standings."; cue = "result"; }
    var questionNumber = mode === "pub" ? count(game.qi) + 1 : count(current.asked);
    var round = Math.max(1, count(game.roundNo));
    var view = {
      phase: phase, title: "The Big Night Quiz", summary: summary, players: players, timed: timed, cue: cue,
      key: ["quiz", count(game.dessieStarted), phase, mode, round, turn, questionNumber, revealed ? "revealed" : "hidden", phase === "lobby" ? players.length : ""].join(":"),
      progress: { mode: mode, label: mode === "wheel" ? "Spin the wheel" : mode === "board" ? "Board race" : mode === "score" ? "Score challenge" : "Pub quiz", current: round, total: mode === "pub" ? count(game.nRounds) || 5 : mode === "score" ? count(game.nRounds) || null : null, team: mode === "pub" ? "All teams" : name }
    };
    if (cur && text(cur.q, 1000)) {
      var choices = mode !== "pub" && game.mode !== "open" && Array.isArray(cur.opts) ? cur.opts.slice(0, 4).map(function (option) { return text(option, 500); }) : [];
      view.question = { text: text(cur.q, 1000), options: choices, category: category(cur), number: mode === "pub" ? Math.max(1, questionNumber - (round - 1) * 10) : questionNumber || 1, total: mode === "pub" ? 10 : mode === "score" ? count(game.rounds) || null : null };
      if (revealed) {
        var answer = text(cur.a, 500), chosen = phase === "result" ? text(cur.pick, 500) : "";
        view.answer = { text: answer, index: choices.indexOf(answer) >= 0 ? choices.indexOf(answer) : null, chosenIndex: chosen && choices.indexOf(chosen) >= 0 ? choices.indexOf(chosen) : null,
          outcome: phase === "result" ? cur.timeout === true ? "Time's up" : cur.ok === true ? "Correct" : "Not this time" : "Answer revealed" };
      }
    }
    if (phase === "mark" && mode === "pub") {
      // Only answers in the completed current round are public; team sheets stay private.
      var questions = Array.isArray(game.qs) ? game.qs : [];
      view.review = questions.filter(function (question) { return count(object(question).r) === round; }).slice(0, 10).map(function (question, index) {
        return { round: round, number: index + 1, question: text(question.q, 1000), answer: text(question.a, 500), category: category(question) };
      });
    }
    if (timed && number(object(cur).ends) > 0) { view.endsAt = cur.ends; view.durationSeconds = game.timer; }
    return view;
  };
});
