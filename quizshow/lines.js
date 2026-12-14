/* Seanie's lines. {n} = player name, {s} = score, {c} = category, {v} = victim. ES5. */
var LINES = {
  open: [
    "Hello, hello, HELLO and welcome to Hit the Buzzer! I'm your host, Seanie, and no, the hair is not a wig.",
    "Good evening and welcome to Hit the Buzzer! I'm Seanie. Grab your phones, they're your buzzers tonight.",
    "Good evening! Eight contestants, one winner, and seven people about to blame the questions.",
    "Welcome! Please put your phones away. If you're going to guess wildly, at least do it yourself. Well, apart from the buzzer bit.",
    "Tonight we'll discover who knows a little about everything, and who's been very convincing up until now.",
    "The rules are simple. Which is encouraging, because I've met the contestants.",
    "Remember, it's only a bit of fun. Unless I win, in which case it's a serious measure of intelligence."
  ],
  lobby: [
    "Come on, come on, join in! Scan the code or type it in on your phone.",
    "The studio's waiting. Scan the code on screen with your phone camera.",
    "I've seen faster joiners at a funeral. Scan that code!"
  ],
  joined: [
    "Welcome {n}! Lovely to have you.",
    "Here's {n}! Fair play, you made it.",
    "Ah, {n}. I've heard things. Mostly good.",
    "{n} has entered the building! Calm yourselves.",
    "Hello {n}! That's a great look on you."
  ],
  ready: [
    "Right, when the captain presses Start, we're off!",
    "Everyone in? The captain's phone has the big Start button."
  ],
  start: [
    "Let's get this show on the road!",
    "Phones at the ready. Fingers on buzzers. Dignity at the door."
  ],
  round: {
    build: "Round one, Easy Money! Everyone answers every question. Get it right and it's a hundred points in the bank.",
    fastest: "Quick on the Draw! Everyone answers, but the quicker you are, the more you get. Speed is everything!",
    bomb: "Ooh, it's the Hot Spud! This spud has a fuse. Answer right to pass it on. Whoever's holding it when it goes bang loses two hundred points.",
    clock: "Beat the Clock! The points start at three hundred and drain away. Lock in your answer fast to keep more of them.",
    steal: "Daylight Robbery! Get it right for fifty points, and the fastest right answer gets to rob a hundred and fifty from anyone they like!",
    final: "This is it. The Last Gasp! Your points become seconds on your clock. Your clock only stops when you get one right. Run out and you're gone. Last one standing wins!"
  },
  pick: [
    "{n}, you're bottom of the pile, so you can pick the category. Take your time. Not too much time.",
    "{n}, as our current underdog, you choose the category.",
    "Over to you, {n}. Pick a category on your phone."
  ],
  picked: [
    "{c}! Brave choice.",
    "{c}. Ooh, interesting.",
    "{c}! I love this one.",
    "{c}. Someone's been studying."
  ],
  allRight: [
    "Everyone got it! Was it too easy? Don't answer that.",
    "Full marks all round! Ye're making me look bad.",
    "All correct! I'll have to find harder ones."
  ],
  noneRight: [
    "Not one of ye! I'm embarrassed for ye.",
    "Zero. Nobody. Nada. Shocking stuff.",
    "Wow. Not a single right answer. My granny would've got that.",
    "Nobody! I'll pretend that didn't happen."
  ],
  someRight: [
    "Well done {n}!",
    "{n} knew that one. Smarty pants.",
    "Nice one, {n}!",
    "Fair play {n}, you're on fire!"
  ],
  oneRight: [
    "Only {n} got it! Take a bow.",
    "{n}, the only genius in the room!",
    "Just {n}! The rest of ye, hang your heads."
  ],
  fastest: [
    "{n} was quickest! Lightning fingers.",
    "Speedy {n} takes the big points!",
    "{n} was fastest. Did you even read the question?"
  ],
  wrong: [
    "{n}, a brilliant answer to a completely different question.",
    "{n}, you were in the right ballpark. Unfortunately, the match was in another county.",
    "Wrong, {n}, but I admire how quickly you committed.",
    "{n}, you delivered that like someone who'd checked.",
    "{n}, would you like to blame the wording, the lighting, or the person beside you?",
    "Bold choice, {n}. Were the other answers too sensible?",
    "{n}, somewhere, a teacher has just sighed without knowing why.",
    "{n}, you've given us something to think about. Mainly how you got there.",
    "I'll give you a moment to distance yourself from that answer, {n}.",
    "Fair play, {n}. Most people would need longer to get it that wrong."
  ],
  right: [
    "Correct, {n}! You've ruined a perfectly good opportunity for me to slag you.",
    "That's right, {n}. You may now look smug for five seconds.",
    "Correct, {n}, and nobody looks more surprised than you.",
    "Well done, {n}! We'll keep going before anyone asks you to explain it."
  ],
  ages: [
    "Take your time. I've only got a mortgage and a life.",
    "I can hear the cogs turning. One of them needs oil.",
    "Are you thinking, or waiting for the question to change?",
    "The clock's ticking. At this stage, even the clock has a guess."
  ],
  slow: [
    "Hello? Is anyone there? You have to actually press something.",
    "Not a single answer. Did the phones fall asleep?"
  ],
  bombStart: [
    "{n}, you're holding the spud first. Hot hot hot!",
    "Here's the spud, {n}. Careful now."
  ],
  bombPass: [
    "Passed to {n}!",
    "Over to {n}!",
    "{n}, catch!",
    "Hot spud for {n}!"
  ],
  bombKeep: [
    "Wrong! Keep holding it, {n}.",
    "Nope, it's still yours {n}!",
    "Ha! You're stuck with it, {n}."
  ],
  boom: [
    "BOOM! {n}, you've been spudded! Minus two hundred.",
    "Kaboom! Unlucky {n}, that's mash now.",
    "BANG! {n} was holding it. Chips everywhere!"
  ],
  steal: [
    "{n}, you were quickest! Who are you robbing?",
    "{n}, pick your victim! Go on, be ruthless."
  ],
  stole: [
    "{n} robs {v}! Daylight robbery!",
    "{n} takes points from {v}. Cold. Ice cold.",
    "Ouch! {v} has been done by {n}!"
  ],
  board: [
    "{n} is out in front with {s}! Can anyone catch them?",
    "At the top it's {n} with {s}. The rest of ye, pull your socks up.",
    "{n} leads on {s}. Plenty still to play for!",
    "{n}, you're in first place. Try to remain someone the rest of us can tolerate."
  ],
  boardLast: [
    "{n}, you're providing a valuable service. Without you, someone else would be last.",
    "{n}, you've a fierce amount of confidence for someone whose score I can see."
  ],
  boardTie: [
    "{n} and {v} are level at the top. Two brilliant minds, or two people getting lucky in exactly the same order."
  ],
  comeback: [
    "A comeback from {n}! Lovely. I'd nearly finished your farewell speech."
  ],
  finalStart: [
    "Clocks are set. The person with the most points has the most time. Good luck!",
    "Clocks are set. One last round separates glory from 'I nearly won this once.'"
  ],
  out: [
    "{n}'s clock is empty! You're out!",
    "And {n} is gone! Thanks for coming!",
    "Goodbye {n}! You were great. Ish.",
    "{n} is out of time. Off you go!"
  ],
  win: [
    "And the winner of Hit the Buzzer is... {n}! Take a bow, you absolute legend!",
    "Ladies and gentlemen, your champion... {n}!",
    "{n} wins! Unbelievable stuff. Somebody get them a trophy!",
    "Congratulations, {n}! You've won bragging rights, and judging by your face, we'll never hear the end of it."
  ],
  outro: [
    "To everyone else: remember, nobody can take this experience away from you. Though several of you have already asked.",
    "Thanks for playing. If you enjoyed yourselves, tell your friends. If you didn't, keep that same confidence you had during the wrong answers.",
    "You've been a wonderful audience. Admittedly, I haven't checked your references.",
    "Goodnight, and drive safely. I've seen enough questionable decisions for one evening."
  ],
  again: [
    "Same again? The captain can press Play again.",
    "Fancy another go? Captain, press Play again!"
  ]
};
