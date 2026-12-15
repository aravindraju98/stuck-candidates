# Benchmark: the real page in a real browser

- Browser: Chrome/159.0.8154.59 (headless). Machine: AMD Ryzen 7 5700X3D 8-Core Processor, 32 GB RAM.
- Same generated messy files as `tests/messy-data.js`. The file is chosen the way a user would (file input), and the clock stops when the first manager's list is on screen.

| Rows | File | Drop file -> list on screen | Table rows drawn | Page elements | Switch manager | Change a job's urgency | Build manager CSV | Browser memory | Rows add up |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|:---:|
| 1,000 | 0.1 MB | **0.08 s** | 142 | 2,686 | 23 ms | 9 ms | 17 ms (0.0 MB) | 3 MB | yes |
| 10,000 | 0.9 MB | **0.33 s** | 1,325 | 19,199 | 163 ms | 171 ms | 17 ms (0.3 MB) | 7 MB | yes |
| 50,000 | 4.6 MB | **1.36 s** | 6,553 | 90,255 | 776 ms | 1023 ms | 28 ms (1.3 MB) | 52 MB | yes |
| 100,000 | 9.1 MB | **2.63 s** | 12,927 | 176,466 | 1519 ms | 1920 ms | 64 ms (2.6 MB) | 104 MB | yes |

