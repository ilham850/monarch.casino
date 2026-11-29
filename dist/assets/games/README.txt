MONARCH CASINO — Per-Game Custom Symbol Assets
==============================================

Each slot game checks its own folder first:
  /public/assets/games/<oyun_adi>/<symbol>.png

Game folders:
  - sevens_on_fire  (ready: 8 custom PNGs + logo.png)
  - hot_sevens      (ready: 8 custom PNGs + logo.png)
  - rich_fruits     (ready: 8 custom PNGs + logo.png)
  - monarch_777     (ready: 8 custom PNGs + logo.png)
  - royal_fruits    (fallback to /public/assets/symbols/)
  - fire_watermelon (fallback to /public/assets/symbols/)
  - golden_cherry   (fallback to /public/assets/symbols/)
  - crown_sevens    (fallback to /public/assets/symbols/)
  - super_hot_20    (fallback to /public/assets/symbols/)

Supported PNG filenames inside each folder:
  - seven.png
  - watermelon.png
  - grape.png
  - plum.png
  - orange.png
  - lemon.png
  - cherry.png
  - scatter.png

Any missing PNG automatically falls back to /public/assets/symbols/<symbol>.png.
Drop new PNGs into any game folder and refresh to see them applied automatically.
