MONARCH CASINO — Custom Audio Files Guide
=========================================

1. Slot Sounds (/public/assets/sounds/slots/):
   Drop MP3 or WAV files with these names to automatically override the built-in Web Audio sounds:
   - stop.mp3        (or stop.wav)       — STOP button pressed
   - win.mp3         (or win.wav)        — Win fanfare
   - big_win.mp3     (or big_win.wav)    — Big / Mega win fanfare
   - line_count.mp3  (or line_count.wav) — Per-line win count tick
   - take_tick.mp3   (or take_tick.wav)  — 200ms TAKE balance transfer tick
   - take_done.mp3   (or take_done.wav)  — TAKE transfer completed
   (Note: SPIN and reel rolling are intentionally 100% silent.)

2. Lucky Jet Sounds (/public/assets/sounds/lucky_jet/):
   - launch.mp3      (or launch.wav)     — Flight takeoff
   - tick.mp3        (or tick.wav)       — Live multiplier rise tick
   - cashout.mp3     (or cashout.wav)    — Cashout success
   - crash.mp3       (or crash.wav)      — Crash event

If a file is not present, clean soft Web Audio API synthesis is used automatically.
