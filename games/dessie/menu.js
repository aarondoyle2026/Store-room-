(function () {
  "use strict";
  var params = new URLSearchParams(location.search), app = params.get("app") === "1", mode = app ? "tv" : params.get("mode") === "laptop" ? "laptop" : "device";
  var device = document.getElementById("mode-device"), laptop = document.getElementById("mode-laptop"), tv = document.getElementById("mode-tv"), hint = document.getElementById("mode-hint");
  function choose(next) {
    mode = next;
    device.setAttribute("aria-pressed", String(mode === "device")); laptop.setAttribute("aria-pressed", String(mode === "laptop")); tv.setAttribute("aria-pressed", String(mode === "tv"));
    hint.textContent = mode === "laptop" ? "One shared game across different locations. Each laptop shows Dessie and the camera call; phones stay as buzzers or private controls." : mode === "tv" ? "Dessie and the scores on the big screen. Players use their own phones; connect a new room for each game." : "Play together on one device, or choose online play inside a game.";
    var help = document.getElementById("tv-help-link");
    help.href = mode === "laptop" ? "laptops.html" : "tv.html?game=thirty" + (app ? "&app=1" : "");
    help.textContent = mode === "laptop" ? "Set up linked laptops →" : "How TV play works →";
    document.querySelectorAll("a[data-game]").forEach(function (link) { link.href = DessieGames.route(link.getAttribute("data-game"), mode, app); });
  }
  device.onclick = function () { choose("device"); }; laptop.onclick = function () { choose("laptop"); }; tv.onclick = function () { choose("tv"); };
  if (app) { device.hidden = true; laptop.hidden = true; tv.setAttribute("data-remote-default", ""); var preview = document.getElementById("host-preview-link"); if (preview) { preview.href += "?app=1"; } }
  choose(mode);
  if (window.DessieHost) { DessieHost.event({ game: "hub", type: "intro", key: "hub:welcome" }); }
}());
