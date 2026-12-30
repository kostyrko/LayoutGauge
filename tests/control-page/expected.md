# Expected numbers

Worked out by hand from `control.css`. They must never be copied from LayoutGauge's output.

| Elements                        | Working                                      | Expected                             |
| ------------------------------- | -------------------------------------------- | ------------------------------------ |
| `#gap-a` and `#gap-b`           | 196 − (100 + 80)                             | 16 px across, 0 down                 |
| the same, with `body.changed`   | 200 − 180                                    | 20 px                                |
| the same, with `body.overlap`   | 180 − 176                                    | 4 px overlap across                  |
| `#gap-a` and `#touch-b`         | 80 − (40 + 40)                               | touching, one above the other        |
| `#gap-a` and `#diagonal`        | 300 − 180, 100 − 80                          | 120 px across, 20 px down            |
| `#inner` in `#outer`            | right 200 − 116, bottom 100 − 52             | left 16, top 12, right 84, bottom 48 |
| `#fraction-a` and `#fraction-b` | CSS gap 15.9, stored in steps of 1/64        | 15.89 px, passes 16±0.1              |
| `#rotated`                      | 100 × √2                                     | 141.42 × 141.42 bounding box         |
| `#scroll-a` and `#scroll-b`     | margin 16                                    | 16 px down                           |
| Buttons in `x-card`             | 94 − (10 + 60)                               | 24 px across                         |
| Buttons in `#modal`             | 144 − (40 + 80)                              | 24 px across                         |
| `#box-content` content          | the CSS size                                 | 200 × 80                             |
| `#box-content` border box       | 200 + 10 + 20 + 4 + 8, 80 + 5 + 15 + 2 + 6   | 242 × 108                            |
| `#box-border` content           | 200 − 42, 80 − 28                            | 158 × 52                             |
| `#flex`                         | gap 8 px between rows, 14 px between columns | row, wrap, center, flex-end          |
| `#grid`                         | 300 − 100 − 20                               | columns 100px 180px                  |

## Rows and the page scan

| Page and elements          | Working                                                | Expected                               |
| -------------------------- | ------------------------------------------------------ | -------------------------------------- |
| `row.html`, `#cards`       | gap 16, and 4 px more margin before the fourth         | 16, 16, 20 and 16 px across            |
| `row.html`, `#wrapped`     | three tiles need 3 × 100 + 2 × 16 = 332 of 340 px      | 16, 16 and 16 px across, 24 px down    |
| `scan.html`, scale of 4 px | 8 and 16 are on it. 13 is not. Nothing else has a size | 13 px padding, left and right, 2 times |
