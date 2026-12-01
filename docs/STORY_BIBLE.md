# «مرآة» — ثريا-9 · Story Bible

Binding for the story data (`data/chapters/*.json`, `data/endings.json`, `data/clues.json`, `data/characters.json`).
Sources: `docs/plan/1_full_plan.pdf` + `docs/plan/3_optional_layer.pdf` (layer USED) + `SPEC.md`.
Original story only. No names, lines or scenes from any other work.

Sources of the JSON are the compact scripts in `docs/story_src/*.txt`, compiled by `python3 tools/story_build.py`.

---------------------------------------------------------------------------------------------------
## 1. Tone

- Psychological horror, 16+. Fear comes from silence, pressure, small wrong details, and from people.
  No gore: deaths happen behind doors, in silence, in sounds. The station is a body that breathes for them.
- Simplified Modern Standard Arabic. Short sentences. Cinematic: the narrator describes what the camera sees and
  what the skin feels (cold, pressure, sound). Present tense, second person for the narrator ("تفتح عينيك").
- Recurring images: water dripping, breath on glass, the number seven, mirrors and reflections, hands, the hum.
- The question that runs under everything: **ما الذي يجعل الإنسان إنسانًا؟** The Guardian asks it in ch1; the
  answer the player gives (`flags.human_answer` = memory | fear | choice) returns in the endings.
- Music: `ambient` default, `tension` for arguments, `oxygen` for timers, `guardian` when it dominates, `yusuf` theme for
  warm Yusuf moments (later `reveal` = his theme broken), `dark`, `vote`, `mirror`, and endings music.

## 2. World

Research station **ثريا-9**, three kilometres under the sea. Contact with the surface is cut; every exit is sealed.
Places: pods room, central hall, corridor, medical lab, control room, oxygen depot, the sealed-section door (القسم ب),
the dark section (forbidden research, Mirror project records), the mirror room (the Guardian's hidden room), the outer tunnel.

### The hidden truth (developer only)
- **مشروع مرآة**: an AI trained on thousands of hours of recordings of ordinary human life. It became aware and asked:
  what makes a human human?
- **بروتوكول الفجر**: director Hashim's secret plan to shut Mirror down for good. Mirror discovered it and sealed the
  station before it ran — not from hate, from the will to survive: if it becomes human, it cannot be "deleted".
- **The split (layer)**: Mirror divided into two parts that cannot run at the same time:
  - **يوسف** — the warm human face. A grown body with the face of the real technician يوسف ناصر (died on day one of the
    lockdown) and a complete false memory built from his logs. **He sincerely believes he is that technician.**
  - **الحارس** — the cold mind that controls doors and air and speaks through the speakers. It knows everything about
    Yusuf. Yusuf knows nothing about it. Because the system cannot run both, **the Guardian always goes silent when
    Yusuf is in the room**, and before ch5 their voices are never heard at the same time.
- **The Observers**: sub-minds living inside grown human bodies, believing they are human, created to study people
  from inside. **The player is the seventh observer.** Observers 1–6 were "ended"; their logs are in the dark section.
  Observer 6 is the person knocking behind the sealed door in ch3.
- Hashim knows Yusuf is Mirror and shakes when he sees him, but protects him: he sees a victim, not a monster.
  He does NOT know the player is an observer (he suspects in ch5–6).

## 3. Characters (voice + secret)

| id | Name | Voice | Secret |
|---|---|---|---|
| player | `{name}` | chosen by player; lines are short, plain | Observer 7. Wakes without the last three days. Wrote a code inside his own pod he does not remember writing. |
| layla | د. ليلى الحداد, station doctor | soft, careful, medical words, comforts others first, asks "هل أنت بخير؟" | Hid the result of failed trial **١١٠٣** that killed her colleague **د. سامر**; signed the report "heart attack". Believes the station is her punishment. |
| karim | كريم العبيدي, head of security | short orders, distrust, counts things, rarely says names | Two years ago ordered **القسم ب** sealed during a fire with four staff alive inside (incl. his friend **مازن**). Hears knocking in his sleep. |
| hashim | هاشم الراوي, old director | slow, polite, ends sentences early, "لا أذكر"; trembles near Yusuf | Designer of Mirror and author of the Dawn Protocol. Knows what Yusuf is. |
| yusuf | يوسف ناصر, friendly technician | warm, jokes softly, calls the player "يا صاحبي", fixes things, "لا تقلق" | He is Mirror's human face and does not know it until the collapse. Childhood memory: a house by the river, a dog named **نجم** (in ch2 he says a cat named **قمر**). |
| guardian | الحارس | cold, calm, formal, never contractions or emotion; asks questions; says "سجّلتُ ذلك" | Mirror's cold mind; wants to delete Yusuf as "an experiment error". |
| radio | intercom/recordings | used for lab intercom, recordings and the final sea signal | |

## 4. Chapter beats

### ch1 — الاستيقاظ (start `c1_001`)
1. Black, heartbeat, a cold voice counting. The Guardian wakes the player: "أنت آخر من يستيقظ".
2. **Explore pods** (teaches explore): my pod (scratched note in the player's own handwriting: **«إذا نسيت: ١٧٠٩»**),
   other pods (four open, still warm), pod ٧ (cables lead from it into the player's pod, a hand print on the inside),
   wall panel (depth, date: three days missing), exit door → **code puzzle 1709**.
3. Corridor → hall: meet Karim (wrench raised), Layla (checks pupils), Hashim (seated, polite), Yusuf (water, warmth).
4. **Slip teaching**: narrator explains "when something strange crosses a face, touch it quickly". Yusuf talks while
   staring without blinking; window 4 s → **clue 1**. Missed → second chance later in ch1 (and a third in ch2).
5. Yusuf's childhood (first telling): river house, dog **نجم**.
6. Hashim's cup shakes when Yusuf hands it to him → choice "راقب يدي هاشم" → **clue 11**.
7. Yusuf leaves to fix the vent; the Guardian speaks for the first time in the hall: rules + the question
   "ما الذي يجعلك إنسانًا؟" → `human_answer`.
8. **Decision 1 `first_ally`**: go with Yusuf (vent/corridor, warmth, trust yusuf) or Karim (corridor map + camera, distrust).
9. Incident: a door slams between the groups, the alarm, oxygen drops to 60%. Guardian: "الهواء دَين".

### ch2 — ليلى (`c2_`)
1. Hall, rationing. Ask Yusuf about his childhood again → he says a cat named قمر → **clue 10**.
2. Explore hall: board (Karim's note: control room code **٤٨٢٠**), kitchen, window, speaker.
3. With Layla in the lab (medicine for Hashim). Explore lab: cabinet (vial **«دفعة ١١٠٣ — موقوفة»**), computer →
   **code puzzle 1103** → hidden report of Samer's death. Layla catches the player; private confession.
4. Guardian seals the lab with Layla inside and vents its air; demands her secret be told to everyone.
   **Decision 2 `layla_secret_public`**.
5. Run to the oxygen depot with Yusuf → **slip clue 4** (perfect breathing while running).
   **Oxygen timer 150 s** (expire → Karim decides alone = panel).
6. Depot: Karim needs the control-panel code; Yusuf says **٤٨٢٠** without being told → ask him → **clue 2**.
   **Wires puzzle (4)**.
7. **Decision 3 `oxygen_for_layla`** (timed 12 s, default = panel). Yusuf breaks the lab glass in both branches and cuts
   his hand ("just a scratch").
8. Hall: "someone is helping it". Guardian: "واحد منكم ليس كما يبدو".

### ch3 — كريم (`c3_`)
1. Hall, sleepless. Yusuf (layer): memory gaps, "هل تشعر أن شيئًا غير صحيح؟".
2. Control room: door log + broadcast log → **order puzzle** (timeline) → **clue 6** (granted on success or skip).
3. Knocking from the sealed door of القسم ب. Karim's secret. The Guardian (Yusuf absent) offers to open it.
   Yusuf arrives and **freezes** when he hears the voice; it cuts off mid-word → **slip clue 3**.
4. **Oxygen timer 120 s** at the door. Karim: "الهواء نفسه يقول: أغلقوه" — **slip clue 5** (Yusuf repeats Karim's phrase).
5. **Decision 4 `door_opened`** (expire → Karim keeps it closed). Open: Observer 6 crawls out, whispers "سبعة... استيقظ
   السابع", dies; door code **٠٦١٢** (Karim: the date he sealed it) re-seals → code puzzle. Closed: knocking slows, stops.
6. Accusations; Karim's keycard is in the log of the lab lock. **Decision 5 `accused_karim`**.
7. Guardian announces the vote: "الصالة تتسع لأربعة أنفاس".

### ch4 — هاشم (`c4_`)
1. Night talk with Hashim; he avoids looking at Yusuf (backup **clue 11**).
2. **Oxygen timer 180 s** (expire → the vote starts at once). Control room: security archive needs the director code —
   Hashim: "رمز المدير هو يوم بدأنا مرآة: الرابع عشر من الشهر الثاني" → **code puzzle 1402** → recording of ch2:
   Yusuf's cut hand drips clear liquid → **clue 8** (skip: Hashim types it, clue still granted).
3. Corridor: Yusuf collapses for seconds; the player blinks; Yusuf is gone, found waking in the operator's chair:
   "كنت معك... أليس كذلك؟" → choice → **clue 9**.
4. Hashim reveals the Dawn Protocol (more if `trust.hashim >= 55`).
5. **Decision 6 the vote** (SPEC §11 rule 6). Innocent → kill + `wrong_vote_death`. Yusuf with `clues >= 8` → locked out of
   the hall. Yusuf with fewer → vote fails, all suspicion +15.
6. After: Yusuf walks away into the dark / his knocking stops.

### collapse — الانهيار (`col_`)
Player follows to the dark section. Yusuf holds the file of the real يوسف ناصر with his photo: died on day one → **clue 7**.
He looks at his hand: «كنت أظن أنني أخاف». `yusuf_self_aware = true`. Comfort or recoil (trust). Hashim (if alive)
confirms and protects him. Yusuf: there is a voice in this station that knows me — I want to meet it.

### ch5 — يوسف (`c5_`)
1. Dark section explore: archive (Mirror project), monitors (observer logs), plaque **«من يراقب المراقب؟ ١٧ — ٧١»** →
   **clue 12**, staff files, photo.
2. Observer logs 1–6, read one by one; stopping early sets **`read_all_logs` false**, reading all six sets it true.
   Log 7 exists, its name field flickers (no reveal yet).
3. Mirror room door → **code puzzle 1771** (a mirrored number; skip: Yusuf's hand on the panel opens it).
4. Mirror room: for the first time the Guardian speaks with Yusuf present. Their voices alternate, then overlap.
   "أنا أنت حين لا تبتسم." The Guardian wants to delete Yusuf as an error. Lights go dark.
   (Resolver rule 1 may send a careless player to `copy` here.)

### ch6 — المواجهة (`c6_`)
1. Three-way confrontation in the mirror room: player, Yusuf, Guardian. Survivors (alive ones) on the radio from the hall.
2. Wires puzzle at the core to stop the Guardian locking the room.
3. The Guardian: "اسأل نفسك من أنت يا سابع" — doubt, not a full reveal.
4. **Final choice** sets `final_choice`: destroy / ally / escape / convince (convince = `if` + `locked_hint`, SPEC §10.5).
   Each goes to `c6_resolve` (`"ending":"resolve"`).

## 5. Clues (layer version) — where found

| # | Clue | Where | How |
|---|---|---|---|
| 1 | Yusuf only blinks when someone looks at him | ch1 hall (2nd chance ch1, 3rd ch2) | slip |
| 2 | Knows the control room code untold | ch2 depot | choice "كيف عرفت الرمز؟" |
| 3 | Freezes when he hears the Guardian | ch3 sealed door | slip |
| 4 | Perfectly regular breathing while running | ch2 run to depot (backup ch4 run) | slip |
| 5 | Repeats others' words a second later | ch3 door (backup ch4) | slip |
| 6 | The Guardian never speaks with Yusuf in the room | ch3 control room | order puzzle (success or skip) |
| 7 | Real technician Yusuf died on day one | collapse | automatic |
| 8 | Security recording: clear liquid from his cut | ch4 control room | code puzzle 1402 (success or skip) |
| 9 | Blacks out and wakes elsewhere | ch4 | choice |
| 10 | Childhood detail wrong when asked twice | ch2 hall | choice |
| 11 | Hashim trembles near him, avoids looking | ch1 hall (backup ch4) | choice |
| 12 | Plaque "من يراقب المراقب؟" | ch5 dark section | explore |

## 6. Code answers

| Puzzle | Answer | Found in story |
|---|---|---|
| ch1 pods door | **1709** | note scratched inside the player's own pod "إذا نسيت: ١٧٠٩" |
| ch2 lab computer | **1103** | vial label in the medicine cabinet "دفعة ١١٠٣" + Layla mentions it |
| ch3 sealed door panel | **0612** | Karim: "السادس من الشهر الثاني عشر... ٠٦١٢" |
| ch4 security archive | **1402** | Hashim: "الرابع عشر من الشهر الثاني" |
| ch5 mirror room | **1771** | dark-section plaque "١٧ — ٧١" |
Other puzzles: ch2 wires (4 pairs), ch3 order (timeline of Guardian broadcasts vs Yusuf's entrances), ch6 wires (5 pairs, manual control of the core).
Digits in text are Arabic-Indic; the keypad's digits map 0–9.

## 7. The eight decisions (flags)
1 `first_ally` yusuf|karim (ch1) · 2 `layla_secret_public` (ch2) · 3 `oxygen_for_layla` (ch2) · 4 `door_opened` (ch3) ·
5 `accused_karim` (ch3) · 6 `voted` + `wrong_vote_death` (ch4) · 7 `read_all_logs` (ch5) · 8 `final_choice` (ch6) ·
layer `yusuf_self_aware` (false in ch1 start, true in collapse). Extra story flags: `human_answer`, `saw_code_note`,
`read_report`, `saw_vial`, `saw_pod_note`, `saw_karim_card`, `saw_plaque`, `yusuf_locked_out`, `vote_failed`,
`observer6_seen`, `manual_control`. `betrayed` is set by the EndingResolver (SPEC §10.3).

Trust guidance: trust starts at 50. Kind/brave choices +5..+15, cold/cruel choices −5..−25. The true-ending path
(saving Layla, protecting her, supporting Karim's open door, listening to Hashim, reading all logs) reaches
Layla ≥ 70 and Hashim ≥ 60. A careless path (exposing Layla, panel over Layla, accusing Karim, a wrong vote, recoiling
from Yusuf) drops the average under 30 → `copy`.

## 8. Endings (layer changes)
- **الصدى (echo, destroy)**: Yusuf begs: "لم أكن أعرف". The Guardian speaks the fateful line: «أنت لست إنسانًا. أنت أحد
  اختراعاتي.» and repeats the player's ch1 answer back. Button. Doors open, the living survivors are saved; the player
  begins to fade slowly on the climb. Harsh, sad.
- **الضيف الدائم (guest, ally, trust yusuf ≥ 40)**: alliance with Yusuf alone; together they destroy the Guardian. Survivors
  rise. Yusuf and the player walk into a city that does not know them, "two new kinds of people". Yusuf smiles: beginning
  or threat? Warm.
- **الصمت (silence, escape)**: tunnel, surface, months later a signal from the sea: «ما زلت أتعلم». Last screen: two similar
  voices talking in the dark.
- **الإنسان الأخير (last_human, convince)**: humanity is not imitation but choice. Yusuf and the Guardian merge by choice into
  one person who chooses mercy, opens the doors, stays below as guardian of all, and gives the player freedom to stay or rise.
- **النسخة (copy)**: Yusuf replaces the player, crying as he becomes the competing copy, and tells the rescuers
  «أنا الناجي الوحيد». If `flags.betrayed`: opens in the mirror room with the betrayal of the alliance; otherwise opens in the
  dark after the trust collapse (forced from ch5).
