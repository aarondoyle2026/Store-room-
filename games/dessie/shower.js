(function (factory) {
  var project = factory();
  if (typeof module === "object" && module.exports) { module.exports = project; }
  if (typeof window !== "undefined") { window.DessieAdapters = window.DessieAdapters || {}; window.DessieAdapters.shower = project; }
})(function () {
  function object(value) { return value && typeof value === "object" ? value : {}; }
  function text(value, limit) { return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, limit || 80) : ""; }
  function number(value) { return typeof value === "number" && isFinite(value) ? value : null; }
  function count(value) { return Math.max(0, Math.floor(number(value) || 0)); }
  var prompts = ["What's the real reason Mammy won't come for Christmas this year?","The Late Late Toy Show will open this year with _.","My nan's secret to a long life: _.","Nothing ruins a wedding faster than _.","What got me barred from the local?","_: the real reason Ryanair now charges for the toilet.","This year's Leaving Cert essay title: \"Discuss _.\"","I could have gone pro, but then _ happened.","What's in the junk drawer?","Breaking news: Gardaí are searching for _.","The secret ingredient in the Christmas pudding is _.","_ is why I'm not allowed back in Lanzarote.","What came up at the parent-teacher meeting?","Tonight on Room to Improve: a family home built entirely around _.","My dating profile just says: _.","What's the worst thing to hear at a funeral?","_ and _: the perfect Sunday.","The HSE's new health campaign: Say no to _.","Why is Daddy crying in the shed?","The All-Ireland final was abandoned due to _.","Step one: _. Step two: _. Step three: profit.","Lidl's middle aisle this week: _.","What's the real reason the Celtic Tiger died?","My Communion money went on _.","What did I bring to the Debs?","_ is my love language.","The group chat has gone silent since someone posted _.","New Irish passport photo rule: no _.","I'm not drunk, I'm just _.","What's that smell in the car?","My spirit animal is _.","The new crisp flavour nobody asked for: _.","Coming soon to Dublin Zoo: _.","What will I be remembered for?","The most Irish thing ever: _ at a wake.","_: guaranteed to clear a dancefloor.","Things you don't say on a first date: _.","The gender reveal went wrong when the box released _.","What's the hold-up at the self-checkout?","Why did the stag do end in A&E?","The best man's speech was ruined by _.","I left my last job because of _.","What's hidden in the hot press?","The Dáil was suspended today after _.","My mother's only advice: \"Never trust _.\"","What do I think about during Mass?","_: the only thing keeping this country going.","Granny's new boyfriend is really into _.","Day 3 of the Gaeltacht: _ has broken out.","What's the WiFi password?","Coming to Netflix: a gritty reboot of _.","Tomorrow's forecast: scattered showers and _.","What's my excuse for being late?","Uncle Mick swears by _ for a hangover.","The new Penneys collection is inspired by _.","At the bottom of the Liffey, divers found _.","What's Santa's dirty little secret?","I didn't get the job because I mentioned _ in the interview.","_: that's how I want to go.","My wedding vows: \"I promise to love you, honour you, and _.\"","What's going on in the smoking area?","Ever since we cut down the fairy tree, the whole village has had _.","Next on Love Island: _ enters the villa.","Rejected Riverdance routine: _.","Why is there a squad car outside the parish hall?","_ is the real reason the bus is late.","What should you never bring to a music festival?","For my 40th, I want _ and _.","It's not a party until someone brings _.","What's that in the back of the freezer?","My dirty little secret: _.","The worst thing to find in your breakfast roll: _.","What's in Mammy's handbag?","The secret to a good céilí: _.","When I die, scatter my ashes over _.","What made the Angelus late?","In 2050, every Irish child will learn about _ in school.","Sorry I missed your call, I was busy with _.","_: a cry for help or a lifestyle choice?","The neighbours are complaining about _.","I've been banned from the Credit Union for _.","The new national anthem is just four minutes of _.","What's keeping me up at night?","My last search: \"_ near me\".","Why are the sheep looking at me like that?","Christmas dinner was ruined when _ came out.","What's the plan for Paddy's Day?","_ + _ = a great night out.","What did I find in my teenager's room?","The real reason Kerry keep winning: _.","The All-Ireland is sponsored by _ this year.","What's the one thing the Leaving Cert doesn't prepare you for?","Ireland's next big export: _.","What's the matchmaker in Lisdoonvarna really offering?","I knew the date was going badly when _.","My therapist says I need to stop _.","The Tidy Towns committee is furious about _.","What really happened on the school tour?","Introducing the new Irish Olympic sport: _.","Mammy, there's _ in the bath again.","My granny left me _ in her will.","Rule one of the WhatsApp group: no _."];
  function publicPrompt(index) { return typeof index === "number" && Math.floor(index) === index ? text(prompts[index], 1200) : ""; }
  function fillPrompt(prompt, cards) { var at = 0, values = (Array.isArray(cards) ? cards : []).slice(0, 8).map(function (value) { return text(value, 500); }); return prompt.replace(/_/g, function () { return values[at++] || "_____"; }) + (prompt.indexOf("_") < 0 && values[0] ? " " + values[0] : ""); }
  function plain(value) { return text(value, 1800).replace(/<[^>]*>/g, ""); }
  return function (state) {
    var game = object(state), allowed = ["lobby", "intro", "pass", "hand", "toczar", "choose", "judge", "result", "over"];
    var phase = allowed.indexOf(game.phase) >= 0 ? game.phase : "lobby";
    var all = Array.isArray(game.players) ? game.players : [], reader = count(game.czar), name = text(object(all[reader]).name);
    var players = all.filter(function (player) { return text(object(player).name); }).map(function (player) { return { name: text(player.name), score: number(player.score) }; });
    var summary, cue = "ready";
    if (phase === "lobby") { summary = "Join the room and choose the game settings on your devices."; cue = "lobby"; }
    else if (phase === "judge") { summary = (name ? name + " is the reader. " : "The reader is choosing. ") + "The human reader judges the funniest submission on their device."; cue = "timeup"; }
    else if (phase === "result") { summary = "The human reader has chosen a round winner. Scores are shown below."; cue = "result"; }
    else if (phase === "over") { summary = "The game has ended. Final scores are shown below."; cue = "winner"; }
    else if (phase === "toczar") { summary = "Pass the device to the reader. Keep submissions anonymous until judging."; }
    else { summary = (name ? name + " is the reader this round. " : "A round is ready. ") + "Read the prompt and choose cards privately on your devices."; if (phase === "intro" || phase === "choose") { cue = "turn"; } }
    var view = {
      phase: phase, title: "Shower of Cards", summary: summary, players: players, timed: false, cue: cue,
      key: ["shower", count(game.dessieStarted), phase, count(game.round), reader, phase === "lobby" ? players.length : ""].join(":")
    };
    if (phase !== "lobby") {
      var prompt = publicPrompt(game.black); if (prompt) { view.prompt = prompt; }
      view.progress = { label: name ? name + " is the reader" : "Pick the funniest answer", current: count(game.round), total: null, team: name };
      if (phase === "judge") {
        var submissions = object(game.subs), order = Array.isArray(game.judge) ? game.judge.slice(0, 40) : [];
        view.cards = order.map(function (id, index) { return { label: "Answer " + (index + 1), text: fillPrompt(prompt, submissions[id]) }; });
      } else if (phase === "result" || phase === "over") {
        var last = object(game.last), answers = Array.isArray(last.all) ? last.all.slice(0, 40) : [], winner = String(last.winner == null ? "" : last.winner);
        var winning = answers.find(function (answer) { return String(answer.id) === winner; });
        var winnerPlayer = all.find(function (player, index) { return String(player.id == null ? index : player.id) === winner; });
        view.cards = answers.map(function (answer, index) { var author = all.find(function (player) { return player.id === answer.id; }); return { label: text(author && author.name || answer.name) || "Answer " + (index + 1), text: Array.isArray(answer.ans) ? fillPrompt(prompt, answer.ans) : plain(answer.text) }; });
        view.result = { title: (text(winnerPlayer && winnerPlayer.name) || "The winner") + (phase === "over" ? " wins the game" : " takes the point"), text: winning ? fillPrompt(prompt, winning.ans) : plain(last.text) || "The reader has chosen." };
      }
    }
    return view;
  };
});
