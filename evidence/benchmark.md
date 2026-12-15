# Benchmark

Engine only (no browser): reading and cleaning the file, then deciding who is stuck. Median of 3 runs (2 for 100,000+ rows).

- Machine: AMD Ryzen 7 5700X3D 8-Core Processor, 16 threads, 32 GB RAM, win32 10.0.26300
- Node v26.13.0. Run on 2026-12-14.
- The test files are generated (`makeMessyCsv` in `tests/benchmark.js`): 3 date formats, 1.5% blank or unreadable dates, 5% exact duplicate rows, 6 managers incl. blank, 3% missing emails, an extra column, Windows line endings.
- Budget from the definition of done: a 10,000-row file in a few seconds.

| Rows | File size | Read + clean | Decide who is stuck | Total | Rows per second | Change one job's urgency (re-decide) | Peak memory |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1,000 | 0.1 MB | 15 ms | 1.9 ms | **17 ms** | 58,559 | 1.3 ms | 62 MB |
| 10,000 | 0.9 MB | 109 ms | 14 ms | **123 ms** | 81,252 | 11 ms | 144 MB |
| 50,000 | 4.6 MB | 510 ms | 74 ms | **584 ms** | 85,683 | 63 ms | 355 MB |
| 100,000 | 9.1 MB | 1.02 s | 216 ms | **1.24 s** | 80,573 | 153 ms | 606 MB |
| 250,000 | 23.2 MB | 2.83 s | 435 ms | **3.27 s** | 76,479 | 413 ms | 1369 MB |

## Making the outputs (biggest manager in each file)

| Rows | Stuck for the biggest manager | Email/HTML table | Manager CSV | All managers CSV | Whole command-line run (start Node, read, write every file) |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 124 | 0.4 ms (0.2 MB) | 0.4 ms (0.0 MB) | 1.4 ms | 90 ms |
| 10,000 | 1,214 | 3.8 ms (1.6 MB) | 1.9 ms (0.3 MB) | 10 ms | 300 ms |
| 50,000 | 5,878 | 15 ms (7.7 MB) | 14 ms (1.2 MB) | 71 ms | 978 ms |
| 100,000 | 11,756 | 42 ms (15.4 MB) | 40 ms (2.6 MB) | 150 ms | 2.02 s |
| 250,000 | 29,006 | 179 ms (38.1 MB) | 107 ms (5.9 MB) | 609 ms | 6.52 s |

## Every size kept the books straight

| Rows | Stuck | On track | Finished | Could not check | Merged duplicates | Adds up |
|---:|---:|---:|---:|---:|---:|:---:|
| 1,000 | 689 | 80 | 121 | 13 | 97 | yes |
| 10,000 | 6,964 | 626 | 1,254 | 96 | 1,060 | yes |
| 50,000 | 34,611 | 3,280 | 6,393 | 512 | 5,204 | yes |
| 100,000 | 69,261 | 6,509 | 12,762 | 1,011 | 10,457 | yes |
| 250,000 | 173,115 | 16,089 | 31,854 | 2,657 | 26,285 | yes |

