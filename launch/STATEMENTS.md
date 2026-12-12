# What the Walter checks exercised

The two filmed replays executed 6,754 of 14,236 executable statements in the selected backend packages. The backend test suite executed 11,080. Together they reached **11,223 (78.8%)**. The remaining 3,013 statements are listed below.

The backend suite finished with **322 passed, 10 skipped**. Both [document](proof.py) and [intelligence](intelligence.py) results matched the saved records. For the decision behind each scene, see the [timestamped walkthrough](COVERAGE.md).

The measurement covers 91 Python files under `backend/agents`, `backend/app` and `backend/core` at backend revision `b5b81a3`. It counts statements, including definitions executed during import. The walkthrough uses a separate function-call check. The suite column observes the main pytest process. It excludes child processes, browser tests, Walter OS, the renderer and other directories. An executed statement can still contain untested decisions.

| Package | Statements | Replays | Tests | Combined | Remaining |
|---|---:|---:|---:|---:|---:|
| Agents | 10,690 | 5,159 (48.3%) | 8,069 (75.5%) | 8,178 (76.5%) | 2,512 |
| Services | 1,181 | 53 (4.5%) | 998 (84.5%) | 998 (84.5%) | 183 |
| Core | 2,365 | 1,542 (65.2%) | 2,013 (85.1%) | 2,047 (86.6%) | 318 |
| Total | 14,236 | 6,754 (47.4%) | 11,080 (77.8%) | 11,223 (78.8%) | 3,013 |

After recording these counts, a [separate citation test](citations.py) exercised all 29 statements in the evidence retrieval module. Run it with `backend/.venv/bin/python -m launch.citations`. Its results are excluded from the two-run totals.

## Reproduce the measurement

Use the repository root and the backend test dependencies. This run used Python 3.12.13 and coverage.py 7.18.0. The document run includes the local revision B quotation. Use an isolated temporary installation to keep the backend environment unchanged.

```sh
(
  set -e
  tmp="$(mktemp -d)"
  py=backend/.venv/bin/python
  uv pip install --target "$tmp/libs" --python "$py" coverage==7.18.0
  export PYTHONPATH="$tmp/libs:$PWD" PYTHONDONTWRITEBYTECODE=1
  export MOCK_MODE=true CHASER_SEND=false LANGFUSE_ENABLED=false
  scope=backend/agents,backend/app,backend/core
  export COVERAGE_FILE="$tmp/replays"
  "$py" -m coverage run --source="$scope" launch/proof.py --check
  "$py" -m coverage run --append --source="$scope" launch/intelligence.py --check
  "$py" -m coverage report
  export COVERAGE_FILE="$tmp/tests"
  "$py" -m coverage run --source="$scope" -m pytest -p no:cacheprovider -q backend/tests
  "$py" -m coverage report
  export COVERAGE_FILE="$tmp/combined"
  "$py" -m coverage combine --keep "$tmp/replays" "$tmp/tests"
  "$py" -m coverage report --show-missing
)
```

## Per-file details

Each row counts statements. The final column gives the source line numbers left untouched by both runs. A dash means every measured statement in that file ran at least once.

### backend/agents

| File | Total | Replays | Tests | Combined | Untouched lines |
|---|---:|---:|---:|---:|---|
| [__init__.py](../backend/agents/__init__.py) | 12 | 12 | 12 | 12 | — |
| [advisor.py](../backend/agents/advisor.py) | 121 | 28 | 112 | 112 | 81–82, 84–87, 108, 162, 166 |
| [amendments.py](../backend/agents/amendments.py) | 121 | 25 | 117 | 117 | 33, 51, 54, 65 |
| [base.py](../backend/agents/base.py) | 84 | 69 | 83 | 83 | 94 |
| [capacity.py](../backend/agents/capacity.py) | 140 | 22 | 135 | 135 | 39, 42, 46, 58, 152 |
| [chaser.py](../backend/agents/chaser.py) | 438 | 151 | 314 | 314 | 74–75, 77, 101, 103–104, 143–147, 166–170, 173–174, 186, 197, 217–218, 220, 222, 224, 226, 237, 289, 291–292, 294–295, 297–298, 300–301, 304, 306–307, 309–310, 312–313, 315, 317–318, 324–329, 331–332, 340, 342–343, 349, 351–352, 354–356, 358–362, 374–380, 383–384, 388–392, 394–395, 461–463, 467, 482–483, 485, 500, 511, 533–534, 536–537, 539, 551, 554, 558, 598–605, 607–611, 617, 646, 648, 650–655, 657 |
| [chaser_autonomy.py](../backend/agents/chaser_autonomy.py) | 187 | 41 | 178 | 178 | 117, 128, 175, 186, 189, 194, 215, 241, 243 |
| [contract_guard.py](../backend/agents/contract_guard.py) | 405 | 319 | 386 | 386 | 58–59, 61, 70–71, 77, 81, 127, 130, 156, 178, 182–183, 193–194, 267, 282, 286, 462 |
| [detective.py](../backend/agents/detective.py) | 172 | 153 | 164 | 164 | 38–39, 61–62, 64, 78, 80–81 |
| [discovery.py](../backend/agents/discovery.py) | 131 | 47 | 127 | 127 | 41, 74, 81, 93 |
| [handoff.py](../backend/agents/handoff.py) | 115 | 97 | 113 | 113 | 42, 71 |
| [headroom.py](../backend/agents/headroom.py) | 254 | 213 | 244 | 244 | 108, 140, 152, 176, 231, 255, 265, 275, 281, 296 |
| [ingest.py](../backend/agents/ingest.py) | 700 | 483 | 574 | 574 | 121–125, 141, 178–179, 187, 199, 236–238, 265–267, 290, 292, 300–301, 311–312, 340, 350–351, 353–358, 361–363, 372–380, 382–383, 398–411, 483, 527–543, 546–549, 570, 601–602, 632–633, 652–653, 659–660, 684, 688–691, 693, 697–709, 711–712, 714, 732, 776, 783, 789–790, 811–812, 845, 878, 884, 892, 894, 901, 903 |
| [ingest_docs.py](../backend/agents/ingest_docs.py) | 145 | 120 | 126 | 126 | 106, 177, 186–187, 190–198, 213, 275–278, 281 |
| [ingest_mapping.py](../backend/agents/ingest_mapping.py) | 163 | 85 | 153 | 153 | 183, 231, 267–268, 271, 273–276, 278 |
| [learning.py](../backend/agents/learning.py) | 60 | 53 | 60 | 60 | — |
| [material_activity.py](../backend/agents/material_activity.py) | 106 | 0 | 94 | 94 | 34, 51, 70, 73, 90–93, 95–96, 161, 164 |
| [negotiation.py](../backend/agents/negotiation.py) | 149 | 136 | 138 | 138 | 39, 42, 46–47, 49, 78–79, 95, 132, 152, 185 |
| [negotiation_prep.py](../backend/agents/negotiation_prep.py) | 103 | 98 | 102 | 102 | 56 |
| [opportunities.py](../backend/agents/opportunities.py) | 80 | 64 | 76 | 76 | 47, 115–117 |
| [planner.py](../backend/agents/planner.py) | 334 | 147 | 183 | 183 | 53–54, 64–70, 73–82, 86–93, 95–98, 100–102, 104–106, 116–123, 168–169, 178–179, 264, 266–267, 274, 276–283, 285–289, 292, 300, 303–304, 306, 309–313, 315, 318–320, 322–325, 327, 329–333, 335–346, 349–351, 353–355, 357–358, 362–365, 367–370, 377–379, 381, 383–391, 402–405, 411–413, 415, 417, 419, 421–422, 425, 435–440, 459 |
| [planner_counts.py](../backend/agents/planner_counts.py) | 52 | 13 | 13 | 13 | 10–21, 23, 25–26, 31–38, 40–55 |
| [planner_delivery.py](../backend/agents/planner_delivery.py) | 186 | 29 | 160 | 160 | 34–39, 48, 50–52, 54, 75, 116, 137–141, 145–147, 161–162, 196, 215–216 |
| [planner_evidence.py](../backend/agents/planner_evidence.py) | 29 | 0 | 0 | 0 | 2, 4, 7–12, 14, 16–24, 26–35, 37 |
| [planner_forecast.py](../backend/agents/planner_forecast.py) | 88 | 25 | 25 | 25 | 34–52, 54–56, 58–77, 79–80, 82–87, 89–96, 98–101, 115 |
| [planner_history.py](../backend/agents/planner_history.py) | 123 | 0 | 85 | 85 | 22–24, 26–31, 50–52, 55, 58, 63–66, 71, 99–100, 104–105, 122, 125, 128, 130, 142–148, 150–151, 153–154 |
| [planner_inputs.py](../backend/agents/planner_inputs.py) | 289 | 22 | 22 | 22 | 18, 23–38, 42–48, 53–71, 75–76, 78–86, 88, 97–103, 105–128, 130–134, 136–142, 144–147, 149–151, 153–172, 174–181, 183–189, 192–194, 197, 199–226, 228, 230, 232–234, 236–241, 243–248, 250–251, 253–254, 256–260, 262–264, 266, 268, 270–271, 275–280, 282–288, 290–309, 311–325, 327–328, 330–341 |
| [planner_options.py](../backend/agents/planner_options.py) | 294 | 21 | 40 | 40 | 19, 25–27, 31–36, 40–48, 52–53, 59, 66, 86–95, 99–119, 123–124, 126–140, 143–148, 150–154, 156–157, 164–172, 174–178, 182–190, 192–195, 198–203, 205–208, 210–225, 228, 232–238, 240–243, 245–261, 263–267, 269, 271, 273–277, 279–280, 282–287, 289–295, 298–302, 305–309, 311, 315–326, 329, 333–342, 344–350, 353, 355–356, 358–360, 362, 365–368, 371–374, 376, 380–383 |
| [planner_outcomes.py](../backend/agents/planner_outcomes.py) | 33 | 0 | 31 | 31 | 17, 36 |
| [planner_people.py](../backend/agents/planner_people.py) | 134 | 93 | 109 | 109 | 20–21, 41, 44–45, 77, 84–85, 126, 146, 151, 153–158, 161–164, 166–169 |
| [planner_queue.py](../backend/agents/planner_queue.py) | 231 | 0 | 40 | 40 | 19, 26, 32, 35–36, 38–46, 49, 51–52, 56–61, 63, 72, 77, 81–90, 92–98, 102–114, 119–122, 124–135, 139–141, 144, 149–153, 155–169, 177, 179–180, 182, 184–186, 188–189, 191–192, 194–204, 209, 212, 214–215, 218, 220, 222–228, 230–234, 239–240, 242–264, 266–275, 280–282, 284–300 |
| [planner_regulatory.py](../backend/agents/planner_regulatory.py) | 288 | 35 | 35 | 35 | 23–26, 46–51, 56–57, 59–60, 65–92, 97–110, 112–115, 121–122, 124–126, 131–137, 139, 144–151, 157, 163–170, 172–176, 178–183, 187–196, 198–209, 211–222, 224–228, 230–254, 256–258, 260–264, 266–269, 271, 273–280, 282–284, 286–287, 289–294, 296–301, 303–304, 306–314, 317–326, 328, 330–341, 343–357, 372 |
| [planner_risk.py](../backend/agents/planner_risk.py) | 133 | 12 | 12 | 12 | 11–34, 41–55, 57–58, 68–77, 79–85, 90–100, 102–104, 106–114, 116–124, 130, 132–135, 139–148, 153–168 |
| [planner_sample.py](../backend/agents/planner_sample.py) | 56 | 5 | 5 | 5 | 9–11, 13–28, 30–32, 38–39, 56–58, 60–64, 66, 68, 70–75, 77–81, 83–87, 91 |
| [portfolio.py](../backend/agents/portfolio.py) | 562 | 362 | 537 | 537 | 64, 104, 176, 186, 222–224, 256, 270, 272, 274, 287, 297, 300, 317, 321, 324, 402, 408, 507, 521, 576, 648, 658, 705 |
| [profiler.py](../backend/agents/profiler.py) | 260 | 232 | 255 | 255 | 62–63, 144, 147, 233 |
| [public_directory.py](../backend/agents/public_directory.py) | 83 | 24 | 75 | 75 | 57, 72, 75, 78, 82, 91–92, 112 |
| [reconciler.py](../backend/agents/reconciler.py) | 86 | 70 | 81 | 81 | 81, 99–102 |
| [reconciler_rules.py](../backend/agents/reconciler_rules.py) | 738 | 510 | 593 | 593 | 122, 150, 235, 387–389, 477–480, 617, 713, 719–720, 771–778, 780–783, 787, 789–793, 845–853, 865, 890, 901–907, 909, 919, 924, 930–931, 933, 937, 945–948, 950, 954, 956, 965–966, 972–973, 980, 984–985, 987–988, 991, 1121, 1123–1124, 1128–1133, 1176, 1317–1320, 1322, 1334, 1340–1344, 1347, 1352, 1366–1369, 1372, 1376, 1391–1393, 1396, 1401, 1416–1419, 1421, 1423, 1427–1428, 1430, 1466, 1577, 1669–1672, 1775, 1777, 1780, 1782–1788, 1790–1800, 1803 |
| [releases.py](../backend/agents/releases.py) | 135 | 68 | 127 | 127 | 49, 110, 116, 127, 129, 150, 162, 164 |
| [reply_review.py](../backend/agents/reply_review.py) | 191 | 29 | 181 | 181 | 94, 100, 106, 158, 180, 188, 192, 201, 210, 213 |
| [revisions.py](../backend/agents/revisions.py) | 42 | 39 | 40 | 40 | 48, 51 |
| [risk.py](../backend/agents/risk.py) | 114 | 83 | 102 | 102 | 53, 78, 85, 87, 158, 170–174, 216–217 |
| [risk_breakers.py](../backend/agents/risk_breakers.py) | 56 | 24 | 44 | 44 | 48–50, 95, 101–107, 113 |
| [risk_playbook.py](../backend/agents/risk_playbook.py) | 170 | 77 | 0 | 77 | 56, 136, 173–174, 181–189, 192–198, 200–201, 204–222, 224–229, 231, 233, 235–236, 244–245, 247–250, 256, 284–291, 299–303, 333–334, 336–337, 346–350, 352–355, 364–366, 368–372, 374 |
| [risk_recourse.py](../backend/agents/risk_recourse.py) | 133 | 25 | 0 | 25 | 44–46, 50–52, 54–57, 61, 66, 76, 78, 82–85, 87–90, 93–109, 111–118, 120–126, 128–132, 150–154, 157–160, 178–180, 182–183, 201–204, 222–226, 228–232, 234–238, 240–246, 248–254, 274, 287 |
| [risk_scoring.py](../backend/agents/risk_scoring.py) | 382 | 313 | 339 | 339 | 98, 110–121, 125, 175–177, 189–191, 197–199, 239–242, 267, 459–461, 584–585, 587–588, 617–619, 627–629, 724, 772 |
| [risk_scout.py](../backend/agents/risk_scout.py) | 43 | 11 | 37 | 37 | 19–20, 25, 44, 71–72 |
| [risk_signals.py](../backend/agents/risk_signals.py) | 574 | 252 | 481 | 481 | 87, 94, 125–137, 141–153, 163, 169, 173–174, 176, 178, 188–189, 270–271, 282–283, 312–313, 334, 337, 371, 377, 382, 385, 399, 407, 409, 503, 507, 522, 609, 611, 630, 632, 642, 650, 653–654, 656, 666, 683, 692, 713, 720, 808, 810, 884, 909, 944, 962–964, 977, 995–997, 1020, 1025, 1041–1042, 1124–1129, 1134–1135, 1141 |
| [roadmap.py](../backend/agents/roadmap.py) | 90 | 9 | 89 | 89 | 78 |
| [rounds.py](../backend/agents/rounds.py) | 278 | 70 | 271 | 271 | 46, 374, 376, 378, 398, 406–407 |
| [savings.py](../backend/agents/savings.py) | 218 | 74 | 212 | 212 | 56, 116, 118, 120, 176, 252 |
| [sourcing_paths.py](../backend/agents/sourcing_paths.py) | 184 | 176 | 174 | 181 | 111, 123, 162 |
| [supplier_updates.py](../backend/agents/supplier_updates.py) | 141 | 27 | 140 | 140 | 17 |
| [watch_plan.py](../backend/agents/watch_plan.py) | 112 | 37 | 106 | 106 | 93, 99, 101, 103, 131, 133 |
| [watcher.py](../backend/agents/watcher.py) | 142 | 29 | 117 | 117 | 32–35, 44, 59–68, 72–73, 94, 97, 101, 145, 168–169, 181, 184 |

### backend/app

| File | Total | Replays | Tests | Combined | Untouched lines |
|---|---:|---:|---:|---:|---|
| [__init__.py](../backend/app/__init__.py) | 8 | 6 | 8 | 8 | — |
| [atlas.py](../backend/app/atlas.py) | 135 | 0 | 111 | 111 | 48–55, 60–62, 70, 89, 93–95, 99, 101, 110, 112, 124, 132, 150, 158 |
| [chaser_api.py](../backend/app/chaser_api.py) | 43 | 0 | 43 | 43 | — |
| [contracts.py](../backend/app/contracts.py) | 27 | 0 | 25 | 25 | 23, 32 |
| [detective.py](../backend/app/detective.py) | 16 | 0 | 16 | 16 | — |
| [discovery.py](../backend/app/discovery.py) | 12 | 0 | 12 | 12 | — |
| [main.py](../backend/app/main.py) | 501 | 0 | 373 | 373 | 35–40, 44–48, 67–74, 87, 89, 91, 94–95, 101, 127, 175, 184, 186–189, 194–197, 203, 217, 228, 255, 260–264, 272, 279, 282–286, 298, 300–304, 309, 311–319, 324–325, 344, 352, 354, 357, 361–362, 365, 367, 387–388, 405–409, 445, 450, 456, 458, 473–475, 481, 491, 505–507, 513, 522, 527, 567, 579, 607, 689–694, 707, 709–711, 717, 719–720, 727–732, 734–735, 737–739, 767 |
| [negotiation.py](../backend/app/negotiation.py) | 25 | 0 | 25 | 25 | — |
| [opportunities.py](../backend/app/opportunities.py) | 17 | 0 | 17 | 17 | — |
| [profiles.py](../backend/app/profiles.py) | 103 | 47 | 99 | 99 | 32, 54, 64, 82 |
| [rounds.py](../backend/app/rounds.py) | 110 | 0 | 104 | 104 | 36, 48, 57–58, 146–147 |
| [savings.py](../backend/app/savings.py) | 24 | 0 | 23 | 23 | 27 |
| [sourcing.py](../backend/app/sourcing.py) | 78 | 0 | 75 | 75 | 21–22, 95 |
| [studio.py](../backend/app/studio.py) | 55 | 0 | 40 | 40 | 39, 62–66, 70–77, 79 |
| [watch_plan.py](../backend/app/watch_plan.py) | 27 | 0 | 27 | 27 | — |

### backend/core

| File | Total | Replays | Tests | Combined | Untouched lines |
|---|---:|---:|---:|---:|---|
| [__init__.py](../backend/core/__init__.py) | 0 | 0 | 0 | 0 | — |
| [atlas.py](../backend/core/atlas.py) | 108 | 102 | 103 | 103 | 26, 80–81, 123, 131 |
| [benchmarks.py](../backend/core/benchmarks.py) | 87 | 72 | 83 | 83 | 34, 84–85, 115 |
| [bids.py](../backend/core/bids.py) | 108 | 23 | 92 | 92 | 40, 42, 44, 56, 58, 72–79, 162–163, 168 |
| [config.py](../backend/core/config.py) | 86 | 81 | 83 | 83 | 21, 33, 96 |
| [coordinator.py](../backend/core/coordinator.py) | 70 | 59 | 61 | 61 | 49, 69, 71–72, 76–79, 88 |
| [events.py](../backend/core/events.py) | 19 | 19 | 19 | 19 | — |
| [fx.py](../backend/core/fx.py) | 79 | 34 | 0 | 34 | 63, 69–71, 73–74, 76–92, 96–101, 105–111, 142–144, 146, 148–151, 153 |
| [intake.py](../backend/core/intake.py) | 34 | 0 | 27 | 27 | 29–33, 40, 43 |
| [llm.py](../backend/core/llm.py) | 131 | 49 | 121 | 121 | 66, 68, 70, 77, 79–80, 87, 129, 151, 188 |
| [mail.py](../backend/core/mail.py) | 177 | 40 | 148 | 148 | 72, 81–84, 91–97, 106–107, 114–115, 126, 133, 148, 153, 159, 163, 166, 173, 202, 208, 211, 216, 226 |
| [models.py](../backend/core/models.py) | 622 | 616 | 621 | 621 | 137 |
| [observability.py](../backend/core/observability.py) | 108 | 78 | 102 | 102 | 27, 30, 38, 68–69, 139 |
| [parsing.py](../backend/core/parsing.py) | 192 | 140 | 151 | 151 | 20, 28–30, 50–51, 57–59, 68–69, 80, 96–107, 127, 137, 139, 143, 163, 172, 180–181, 188–189, 202, 205–209, 238 |
| [policy.py](../backend/core/policy.py) | 54 | 43 | 53 | 53 | 77 |
| [replay.py](../backend/core/replay.py) | 146 | 0 | 54 | 54 | 46–49, 57–64, 66–80, 86–89, 91–92, 96–108, 123, 127, 137–140, 142–152, 155, 160–167, 171–189, 193 |
| [store.py](../backend/core/store.py) | 144 | 109 | 138 | 138 | 76, 155, 182, 220, 226, 251 |
| [supplier_link.py](../backend/core/supplier_link.py) | 109 | 0 | 71 | 71 | 47, 56–64, 72, 86–99, 109, 113, 127–130, 134, 142, 153–155, 157–158 |
| [trace.py](../backend/core/trace.py) | 38 | 30 | 37 | 37 | 31 |
| [versions.py](../backend/core/versions.py) | 53 | 47 | 49 | 49 | 72–73, 75–76 |
