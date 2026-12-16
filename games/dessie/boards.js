/* Shared laptop board artwork. Input is the public projector, never a private game state. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  else { root.DessieBoards = api; }
}(typeof window !== "undefined" ? window : this, function () {
  "use strict";
const O="#141821", SK="#efc6a4";
const S=`stroke="${O}" stroke-opacity=".55" stroke-width="1.5" stroke-linejoin="round"`;
const TC=`style="fill:var(--tc)"`;
const DEFS=`<defs><linearGradient id="dsb-cshd" x1="0" x2="1" y1="0" y2="0"><stop offset=".38" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient><radialGradient id="dsb-chl" cx=".3" cy=".2" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
const SH=d=>`<path d="${d}" fill="url(#dsb-cshd)"/><path d="${d}" fill="url(#dsb-chl)"/>`;
const SHC=(cx,cy,r)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#dsb-cshd)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#dsb-chl)"/>`;
const SHAPE=(d,fill)=>`<path d="${d}" ${fill} ${S}/>${SH(d)}`;
const BALL=(cx,cy,r,fill)=>`<circle cx="${cx}" cy="${cy}" r="${r}" ${fill} ${S}/>${SHC(cx,cy,r)}`;
const BASE=`<ellipse cx="50" cy="96" rx="31" ry="4.5" fill="#000" opacity=".28"/><path d="M21 88v3.6c0 3.6 13 6.4 29 6.4s29-2.8 29-6.4V88" fill="#222a3a"/><path d="M21 91.6c0 3.6 13 6.4 29 6.4s29-2.8 29-6.4" fill="none" stroke="#fff" stroke-opacity=".12"/><ellipse cx="50" cy="88" rx="29" ry="6.2" ${TC}/><ellipse cx="50" cy="88" rx="29" ry="6.2" fill="url(#dsb-cshd)"/><ellipse cx="44" cy="86.4" rx="15" ry="2" fill="#fff" opacity=".3"/>`;
const EYES=(y,dx=5.2)=>`<circle cx="${50-dx}" cy="${y}" r="2.2" fill="${O}"/><circle cx="${50+dx}" cy="${y}" r="2.2" fill="${O}"/><circle cx="${50-dx+.8}" cy="${y-.8}" r=".75" fill="#fff"/><circle cx="${50+dx+.8}" cy="${y-.8}" r=".75" fill="#fff"/>`;
const SMILE=y=>`<path d="M46.8 ${y} q3.2 2.4 6.4 0" fill="none" stroke="${O}" stroke-width="1.5" stroke-linecap="round" opacity=".75"/>`;
const BLUSH=y=>`<ellipse cx="41.5" cy="${y}" rx="2.4" ry="1.4" fill="#e3837f" opacity=".4"/><ellipse cx="58.5" cy="${y}" rx="2.4" ry="1.4" fill="#e3837f" opacity=".4"/>`;
const FACE=(y)=>EYES(y)+BLUSH(y+4.5)+SMILE(y+5.5);
const HEAD=(cy=36,r=13,fill=`fill="${SK}"`)=>BALL(50,cy,r,fill);
const ROBE="M33 87C33 68 38 56 50 54C62 56 67 68 67 87Z";
const GOLD="#d6b26e";
const CHARS={
 classic:{name:"Classic",d:`${SHAPE("M41 44C41 60 31 74 29 87H71C69 74 59 60 59 44Z",TC)}<ellipse cx="50" cy="43" rx="14" ry="4" ${TC} ${S}/><ellipse cx="50" cy="43" rx="14" ry="4" fill="url(#dsb-cshd)"/>${BALL(50,27,12,TC)}<circle cx="45.5" cy="22.5" r="3.2" fill="#fff" opacity=".35"/>`},
 princess:{name:"Princess",d:`<path d="M36 40C34 24 42 20 50 20S66 24 64 40L66 58C58 62 42 62 34 58Z" fill="#4a2c22" ${S}/>${SHAPE("M30 87C33 72 40 62 44 55H56C60 62 67 72 70 87Z",TC)}<path d="M44 55H56L54 62H46Z" fill="#fff" opacity=".22"/><path d="M32 82Q50 88 68 82" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.5"/>${HEAD(37,12.5)}<path d="M37.5 35C39 26 45 24 50 24S61 26 62.5 35C58 30 54 29 50 29S42 30 37.5 35Z" fill="#4a2c22"/><path d="M40 25L41.5 15L45.5 21L50 12L54.5 21L58.5 15L60 25Z" fill="${GOLD}" ${S}/><circle cx="50" cy="21.5" r="1.8" ${TC}/>${FACE(37)}`},
 knight:{name:"Knight",d:`${SHAPE(ROBE,TC)}<path d="M50 60V82M43 68H57" stroke="#eef1f5" stroke-width="3.2" stroke-linecap="round" opacity=".85"/><ellipse cx="36" cy="57" rx="6" ry="4.5" fill="#b9c1ce" ${S}/><ellipse cx="64" cy="57" rx="6" ry="4.5" fill="#b9c1ce" ${S}/><path d="M50 19C46 9 54 5 60 6C57 10 60 14 63 15C57 16 53 17 50 19Z" ${TC} ${S}/>${SHAPE("M37 50V35C37 24 43 19 50 19S63 24 63 35V50Z",'fill="#c4cbd7"')}<rect x="40" y="33" width="20" height="6.5" rx="3.2" fill="${O}"/><circle cx="45" cy="36.2" r="1.3" fill="#9ee7ff"/><circle cx="55" cy="36.2" r="1.3" fill="#9ee7ff"/><path d="M50 21V31M44 44H56" stroke="${O}" stroke-opacity=".35" stroke-width="1.2"/>`},
 wizard:{name:"Wizard",d:`${SHAPE("M30 87C33 68 39 56 50 54C61 56 67 68 70 87Z",TC)}<path d="M46 56H54L52 87H48Z" fill="${GOLD}" opacity=".55"/>${HEAD(40,12)}${EYES(39,4.8)}<path d="M38.5 43C40 58 45 64 50 66C55 64 60 58 61.5 43C57 47 54 48 50 48S43 47 38.5 43Z" fill="#ebe8e1" ${S}/>${SHAPE("M35 31L53 3L66 31Z",TC)}<ellipse cx="50" cy="31" rx="20" ry="4.2" ${TC} ${S}/><ellipse cx="50" cy="31" rx="20" ry="4.2" fill="url(#dsb-cshd)"/><path d="M38.5 28.5Q50 32 61.5 28.5" fill="none" stroke="${GOLD}" stroke-width="2"/><path d="M51.5 13l1.2 2.7 2.9.3-2.2 1.9.7 2.8-2.6-1.5-2.6 1.5.7-2.8-2.2-1.9 2.9-.3z" fill="${GOLD}"/>`},
 pirate:{name:"Pirate",d:`${SHAPE(ROBE,TC)}<path d="M44 55L50 66L56 55Z" fill="#f1ede6" ${S}/><path d="M35 62V87M65 62V87" stroke="${GOLD}" stroke-width="1.6" opacity=".8"/><circle cx="46" cy="72" r="1.4" fill="${GOLD}"/><circle cx="46" cy="79" r="1.4" fill="${GOLD}"/>${HEAD(38,12.5)}${EYES(38)}<ellipse cx="44.8" cy="38" rx="4" ry="3.6" fill="${O}"/><path d="M37.5 34L44.8 36.5L63 31" fill="none" stroke="${O}" stroke-width="1.3"/>${SMILE(44)}<path d="M28 30C34 19 42 16 50 16S66 19 72 30C64 26 36 26 28 30Z" fill="#222833" ${S}/><path d="M33 28.6C42 26 58 26 67 28.6" fill="none" stroke="${GOLD}" stroke-width="1.6"/><circle cx="50" cy="22" r="2.2" fill="#eef1f5"/>`},
 robot:{name:"Robot",d:`<rect x="25" y="60" width="8" height="18" rx="4" fill="#aab3c2" ${S}/><rect x="67" y="60" width="8" height="18" rx="4" fill="#aab3c2" ${S}/>${SHAPE("M38 87V62C38 58 41 56 45 56H55C59 56 62 58 62 62V87Z",TC)}<rect x="43" y="64" width="14" height="9" rx="2.5" fill="${O}" opacity=".55"/><circle cx="46.5" cy="68.5" r="1.4" fill="#7ee0c3"/><circle cx="50" cy="68.5" r="1.4" fill="${GOLD}"/><circle cx="53.5" cy="68.5" r="1.4" fill="#e3837f"/><rect x="46" y="51" width="8" height="6" fill="#8d97a8"/><path d="M50 22V12" stroke="${O}" stroke-opacity=".7" stroke-width="1.8"/>${BALL(50,10.5,3.4,TC)}${SHAPE("M34 30C34 25 37 22 42 22H58C63 22 66 25 66 30V44C66 49 63 52 58 52H42C37 52 34 49 34 44Z",'fill="#cfd5df"')}<rect x="38.5" y="31" width="23" height="10" rx="5" fill="${O}"/><rect x="42" y="34.2" width="6" height="3.6" rx="1.8" fill="#7fe3ff"/><rect x="52" y="34.2" width="6" height="3.6" rx="1.8" fill="#7fe3ff"/><path d="M44 46.5H56" stroke="${O}" stroke-opacity=".45" stroke-width="1.5" stroke-dasharray="2 1.6"/>`},
 astronaut:{name:"Astronaut",d:`<rect x="35" y="56" width="30" height="24" rx="6" fill="#aab3c2" ${S}/>${SHAPE("M33 87C33 68 38 57 50 55C62 57 67 68 67 87Z",'fill="#eceff3"')}<rect x="43" y="65" width="14" height="9" rx="2" ${TC} ${S}/><path d="M33 80H67" stroke="${TC==="x"?"":"#aab3c2"}" stroke-width="2"/>${BALL(50,35,16,'fill="#eceff3"')}<ellipse cx="50" cy="36.5" rx="11.5" ry="9.5" ${TC} ${S}/><ellipse cx="50" cy="36.5" rx="11.5" ry="9.5" fill="url(#dsb-cshd)"/><path d="M42.5 33.5C43.5 30 46.5 28.5 50 28.5" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2" stroke-linecap="round"/><circle cx="57" cy="40" r="1.4" fill="#fff" opacity=".5"/>`},
 dragon:{name:"Dragon",d:`<path d="M37 64L14 46L19 66L10 70L33 80Z M63 64L86 46L81 66L90 70L67 80Z" ${TC} ${S} opacity=".9"/><path d="M37 64L14 46L19 66L10 70L33 80Z M63 64L86 46L81 66L90 70L67 80Z" fill="#000" opacity=".22"/>${SHAPE("M34 87C30 66 38 53 50 51C62 53 70 66 66 87Z",TC)}<path d="M42 87C42 71 45 62 50 61C55 62 58 71 58 87Z" fill="#efdcae" ${S}/><path d="M44 70H56M43.5 76H56.5M43 82H57" stroke="${O}" stroke-opacity=".2" stroke-width="1.2"/><path d="M39 27L35 13L45 24Z M61 27L65 13L55 24Z" fill="#efe4c8" ${S}/>${BALL(50,36,14,TC)}<ellipse cx="50" cy="43" rx="7.5" ry="4.8" fill="#fff" opacity=".22"/><circle cx="47.3" cy="42.5" r="1" fill="${O}"/><circle cx="52.7" cy="42.5" r="1" fill="${O}"/>${EYES(34,5.6)}`},
 unicorn:{name:"Unicorn",d:`<path d="M65 82C78 82 82 72 79 62C76 70 70 73 64 74Z" ${TC} ${S}/>${SHAPE("M34 87C32 67 39 55 50 53C61 55 68 67 66 87Z",'fill="#f3f0f6"')}<path d="M38 26L37 16L45 23Z M62 26L63 16L55 23Z" fill="#f3f0f6" ${S}/>${BALL(50,37,13,'fill="#f3f0f6"')}<path d="M36 46C30 32 38 22 47 22C57 21 66 27 63 40C60 31 55 29 50 29C43 29 38 35 36 46Z" ${TC} ${S}/><path d="M46.5 24L50 4L53.5 24Z" fill="${GOLD}" ${S}/><path d="M47.5 19L52.5 17M48.3 13L52 11.8" stroke="${O}" stroke-opacity=".45" stroke-width="1"/>${FACE(38)}`},
 cat:{name:"Cat",d:`<path d="M65 84C80 82 82 68 76 60" fill="none" stroke="${O}" stroke-opacity=".55" stroke-width="7.5" stroke-linecap="round"/><path d="M65 84C80 82 82 68 76 60" fill="none" style="stroke:var(--tc)" stroke-width="5" stroke-linecap="round"/>${SHAPE("M35 87C33 68 39 56 50 54C61 56 67 68 65 87Z",TC)}<ellipse cx="50" cy="76" rx="8" ry="9.5" fill="#fff" opacity=".3"/><path d="M38 31L37 14L48 25Z M62 31L63 14L52 25Z" ${TC} ${S}/><path d="M40 27L39.5 18.5L45 24Z M60 27L60.5 18.5L55 24Z" fill="#e8a0a6" opacity=".7"/>${BALL(50,37,14,TC)}<ellipse cx="50" cy="44" rx="6.5" ry="4.5" fill="#fff" opacity=".35"/>${EYES(36,5.6)}<path d="M48.3 41.5h3.4l-1.7 2z" fill="#e8a0a6"/><path d="M36 42.5l8 .8M36 46l8-.8M64 42.5l-8 .8M64 46l-8-.8" stroke="${O}" stroke-opacity=".45" stroke-width=".9"/>`},
 ghost:{name:"Ghost",d:`${SHAPE("M31 86V44C31 29 39 20 50 20S69 29 69 44V86L63.5 81L57 86L50 81L43 86L36.5 81Z",TC)}<path d="M31 58L22 52M69 58L78 52" stroke="${O}" stroke-opacity=".5" stroke-width="2.5" stroke-linecap="round"/><ellipse cx="44" cy="44" rx="3.2" ry="4.6" fill="${O}"/><ellipse cx="56" cy="44" rx="3.2" ry="4.6" fill="${O}"/><circle cx="45" cy="42.5" r="1" fill="#fff"/><circle cx="57" cy="42.5" r="1" fill="#fff"/><ellipse cx="50" cy="56" rx="3" ry="3.8" fill="${O}" opacity=".85"/>`},
 leprechaun:{name:"Leprechaun",d:`${SHAPE(ROBE,TC)}<rect x="34" y="76" width="32" height="5" fill="#1d222c"/><rect x="46.5" y="75" width="7" height="7" rx="1" fill="none" stroke="${GOLD}" stroke-width="1.8"/>${HEAD(40,12)}${EYES(39,4.8)}${BLUSH(43.5)}<path d="M38.5 43C40 56 45 60 50 61C55 60 60 56 61.5 43C57 47 54 47.5 50 47.5S43 47 38.5 43Z" fill="#c4622d" ${S}/>${SMILE(45.5)}${SHAPE("M38 29L39.5 9H60.5L62 29Z",TC)}<ellipse cx="50" cy="29.5" rx="18" ry="3.6" ${TC} ${S}/><rect x="38.8" y="22" width="22.4" height="5" fill="#1d222c"/><rect x="47" y="21" width="6" height="7" rx="1" fill="none" stroke="${GOLD}" stroke-width="1.6"/>`},
 penguin:{name:"Penguin",d:`<ellipse cx="42" cy="86" rx="6" ry="2.6" fill="#e08a3c" ${S}/><ellipse cx="58" cy="86" rx="6" ry="2.6" fill="#e08a3c" ${S}/>${SHAPE("M50 18C64 18 72 34 72 56C72 74 63 85 50 85S28 74 28 56C28 34 36 18 50 18Z",'fill="#1f2534"')}<path d="M50 40C59 40 63 52 63 64C63 76 57 82 50 82S37 76 37 64C37 52 41 40 50 40Z" fill="#f2f0eb"/><circle cx="44.5" cy="32" r="2.3" fill="#fff"/><circle cx="55.5" cy="32" r="2.3" fill="#fff"/><circle cx="45" cy="32.3" r="1.2" fill="${O}"/><circle cx="56" cy="32.3" r="1.2" fill="${O}"/><path d="M46 37.5H54L50 42.5Z" fill="#e08a3c" ${S}/><path d="M31 49Q50 56 69 49V54Q50 61 31 54Z" ${TC} ${S}/><path d="M60 54L63 68L56 66Z" ${TC} ${S}/>`},
 fairy:{name:"Fairy",d:`<ellipse cx="34" cy="55" rx="10" ry="17" transform="rotate(-28 34 55)" fill="#dff3ff" opacity=".75" ${S}/><ellipse cx="66" cy="55" rx="10" ry="17" transform="rotate(28 66 55)" fill="#dff3ff" opacity=".75" ${S}/>${SHAPE("M33 87C36 73 41 63 45 57H55C59 63 64 73 67 87Z",TC)}<path d="M66 70L76 52" stroke="${O}" stroke-opacity=".6" stroke-width="1.6" stroke-linecap="round"/><path d="M77 45l1.6 3.6 3.9.4-2.9 2.6.9 3.8-3.5-2-3.5 2 .9-3.8-2.9-2.6 3.9-.4z" fill="${GOLD}"/><circle cx="50" cy="22" r="6.5" fill="#b77b98" ${S}/>${HEAD(37,12)}<path d="M38 35C39.5 26 45 24.5 50 24.5S60.5 26 62 35C58 30.5 54 29.5 50 29.5S42 30.5 38 35Z" fill="#b77b98"/>${FACE(37)}`}
};
const DEF_CHARS=["princess","knight","wizard","dragon","robot","astronaut"];
const charOf=(t,i)=>CHARS[t.char]?t.char:DEF_CHARS[i%DEF_CHARS.length];
const charSVG=id=>`<svg viewBox="0 0 100 100" aria-hidden="true" style="overflow:visible">${DEFS}${BASE}${(CHARS[id]||CHARS.classic).d}</svg>`;

  var NS = "http://www.w3.org/2000/svg";
  var SPECIAL_ICONS = { double: "★", lightning: "⚡", free: "◎" };
  var SPECIAL_NAMES = { double: "Double", lightning: "Lightning", free: "Free roll" };
  var COLORS = ["#e4776b", "#5ba3d9", "#6fbf9a", "#d9a441", "#9b87d6", "#d08a5a"];
  function integer(value, fallback) { return typeof value === "number" && isFinite(value) ? Math.floor(value) : fallback; }
  function color(value, index) { return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : COLORS[index % COLORS.length]; }
  function layout(value) {
    var goal = Math.max(12, Math.min(60, integer(value, 36)));
    var cols = goal <= 24 ? 8 : goal <= 48 ? 10 : 12;
    var rows = Math.ceil((goal + 1) / cols);
    return { goal: goal, cols: cols, rows: rows, width: cols * 100, height: rows * 100 + 28,
      point: function (square) { var at = Math.max(0, Math.min(goal, integer(square, 0))), row = Math.floor(at / cols), col = at % cols; return { x: (row % 2 ? cols - col - 1 : col) * 100 + 50, y: row * 100 + 64 }; } };
  }
  function element(doc, tag, cls, text) { var node = doc.createElement(tag); if (cls) { node.className = cls; } if (text !== undefined) { node.textContent = text; } return node; }
  function svgNode(doc, tag, attrs, text) {
    var node = doc.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (name) { node.setAttribute(name, String(attrs[name])); });
    if (text !== undefined) { node.textContent = String(text); }
    return node;
  }
  function render(view, doc) {
    var board = view && view.board;
    if (!board || board.kind !== "thirty" || !doc) { return null; }
    var shape = layout(board.goal), teams = (Array.isArray(board.teams) ? board.teams : []).slice(0, 6), turn = Math.max(0, Math.min(teams.length - 1, integer(board.turn, 0)));
    var current = teams[turn], winner = teams[integer(board.winner, -1)], complete = view.phase === "winner" || view.phase === "over";
    var root = element(doc, "section", "ds-thirty-board"); root.setAttribute("aria-label", "Thirty Seconds Flat board");
    var meta = element(doc, "div", "ds-board-meta"), active = element(doc, "div", "ds-board-active");
    active.style.setProperty("--team-color", color((winner || current || {}).color, turn));
    active.appendChild(element(doc, "small", "", winner ? "AT THE FINISH" : complete ? "FINAL BOARD" : view.phase === "turn" ? "ON THE CLOCK" : "UP NEXT"));
    active.appendChild(element(doc, "strong", "", String(winner ? winner.name : complete ? "Match complete" : (current || {}).name || "The race to " + shape.goal)));
    var effect = current && SPECIAL_NAMES[current.effect];
    if (!winner && effect) { active.appendChild(element(doc, "span", "ds-board-effect", SPECIAL_ICONS[current.effect] + " " + effect + " this turn")); }
    meta.appendChild(active);
    var dice = element(doc, "div", "ds-board-dice"), face = element(doc, "span", "ds-die");
    var roll = integer(board.die, -1); face.textContent = board.diceEnabled === false ? "–" : roll >= 0 && roll <= 2 ? String(roll) : "?";
    dice.appendChild(face); dice.appendChild(element(doc, "small", "", board.diceEnabled === false ? "Dice off" : "Dice deduction")); meta.appendChild(dice); root.appendChild(meta);
    var surface = element(doc, "div", "ds-board-surface"), svg = svgNode(doc, "svg", { viewBox: "0 0 " + shape.width + " " + shape.height, role: "img", "aria-label": "Race track from GO to " + shape.goal + ", with team pieces" });
    var points = [];
    for (var i = 0; i <= shape.goal; i++) { var p = shape.point(i); points.push(p.x + " " + p.y); }
    var road = "M" + points.join(" L");
    svg.appendChild(svgNode(doc, "path", { d: road, fill: "none", stroke: "#070b15", "stroke-width": 24, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    svg.appendChild(svgNode(doc, "path", { d: road, fill: "none", stroke: "#d6b26e", "stroke-width": 3, "stroke-dasharray": "8 10", opacity: ".45" }));
    var specials = {};
    (Array.isArray(board.specials) ? board.specials : []).forEach(function (special) { if (special && SPECIAL_ICONS[special.type] && integer(special.position, -1) > 0 && special.position < shape.goal) { specials[special.position] = special.type; } });
    for (var square = 0; square <= shape.goal; square++) {
      var center = shape.point(square), special = specials[square], kind = square === 0 ? "start" : square === shape.goal ? "end" : special || (square % 5 === 0 ? "five" : "normal");
      var tile = svgNode(doc, "g", { "class": "ds-board-tile ds-tile-" + kind, "data-square": square });
      tile.appendChild(svgNode(doc, "title", {}, square === 0 ? "GO" : square === shape.goal ? "Finish at " + square : "Square " + square + (special ? ": " + SPECIAL_NAMES[special] : "")));
      tile.appendChild(svgNode(doc, "rect", { x: center.x - 35, y: center.y - 27, width: 70, height: 66, rx: 16, "class": "ds-tile-base" }));
      tile.appendChild(svgNode(doc, "rect", { x: center.x - 35, y: center.y - 35, width: 70, height: 66, rx: 16, "class": "ds-tile-face" }));
      tile.appendChild(svgNode(doc, "path", { d: "M" + (center.x - 27) + " " + (center.y - 24) + " Q" + center.x + " " + (center.y - 36) + " " + (center.x + 27) + " " + (center.y - 24), "class": "ds-tile-shine", fill: "none", "stroke-width": 3 }));
      var label = square === 0 ? "GO" : square === shape.goal ? "END" : special ? SPECIAL_ICONS[special] : String(square);
      tile.appendChild(svgNode(doc, "text", { x: center.x, y: center.y + (special ? 10 : 7), "class": "ds-tile-label" }, label));
      if (special) { tile.appendChild(svgNode(doc, "text", { x: center.x - 24, y: center.y - 16, "class": "ds-tile-number" }, square)); }
      svg.appendChild(tile);
    }
    var groups = {};
    teams.forEach(function (team, index) { var at = Math.max(0, Math.min(shape.goal, integer(team.position, 0))); (groups[at] = groups[at] || []).push(index); });
    Object.keys(groups).forEach(function (square) {
      var peers = groups[square], center = shape.point(Number(square));
      peers.forEach(function (index, order) {
        var team = teams[index], angle = peers.length > 1 ? order / peers.length * Math.PI * 2 - Math.PI / 2 : 0;
        var dx = peers.length > 1 ? Math.cos(angle) * 23 : 0, dy = peers.length > 1 ? Math.sin(angle) * 13 : 0;
        var piece = svgNode(doc, "g", { "class": "ds-board-piece" + (index === turn ? " is-active" : ""), transform: "translate(" + (center.x - 37 + dx) + " " + (center.y - 72 + dy) + ")", "data-team": index, "data-position": square });
        piece.style.setProperty("--tc", color(team.color, index));
        piece.appendChild(svgNode(doc, "title", {}, String(team.name || "Team " + (index + 1)) + ": square " + square));
        /* Only fixed, allowlisted artwork enters SVG markup; all game labels use textContent. */
        var art = svgNode(doc, "g", {}); art.innerHTML = charSVG(Object.prototype.hasOwnProperty.call(CHARS, team.character) ? team.character : DEF_CHARS[index]);
        var picture = art.firstChild; if (picture) { picture.setAttribute("width", "74"); picture.setAttribute("height", "74"); }
        piece.appendChild(art); svg.appendChild(piece);
      });
    });
    surface.appendChild(svg); root.appendChild(surface);
    var footer = element(doc, "div", "ds-board-footer"), positions = element(doc, "div", "ds-board-positions");
    teams.forEach(function (team, index) { var chip = element(doc, "span", "ds-board-team" + (index === turn ? " is-active" : "")); chip.style.setProperty("--team-color", color(team.color, index)); chip.appendChild(element(doc, "i", "", "")); chip.appendChild(element(doc, "b", "", String(team.name || "Team " + (index + 1)))); chip.appendChild(element(doc, "span", "", Math.max(0, Math.min(shape.goal, integer(team.position, 0))) + "/" + shape.goal)); positions.appendChild(chip); });
    footer.appendChild(positions);
    if (Object.keys(specials).length) {
      var legend = element(doc, "div", "ds-board-legend");
      ["double", "lightning", "free"].forEach(function (type) { var item = element(doc, "span", "ds-legend-" + type); item.appendChild(element(doc, "b", "", SPECIAL_ICONS[type])); item.appendChild(element(doc, "span", "", SPECIAL_NAMES[type])); legend.appendChild(item); }); footer.appendChild(legend);
    }
    root.appendChild(footer); return root;
  }
  return { render: render, layout: layout };
}));
