# Testing and Benchmarking Suite

This directory contains the testing and benchmarking suite for the `getMe` key-value store server. The purpose of this suite is to measure the performance of the core storage engine under various workloads, identify potential bottlenecks, and ensure data correctness.

## Purpose

- **Performance Measurement**: To get concrete numbers on the throughput (operations per second) and latency (nanoseconds per operation) of `Put`, `Get`, `Delete`, `BatchPut`, and `BatchGet` operations.
- **Allocation Analysis**: To measure how much memory is allocated (`B/op`) and how many distinct allocations are made (`allocs/op`) for each operation. This is critical for diagnosing garbage collector pressure.
- **Concurrency and Stress Testing**: To test the database's stability and performance under high-concurrency scenarios with many goroutines reading and writing at the same time.
- **Correctness Verification**: To ensure that data remains consistent and is not corrupted during high-volume, concurrent operations, and to verify API edge cases.

## How to Run Tests and Benchmarks

The tests use Go's built-in `testing` package. This directory is a separate Go
module. Run commands here; `go test ./...` in
`server/` does not include it. The repository root is a workspace, not a root
module. The shell examples below start from the repository root.

Tests create stores in temporary directories and call controllers in-process.
They do not require a running daemon, Docker, or access to the production data
directory. Use Go 1.23.1 or newer. Set `GOWORK=off` to verify this module without
the local workspace.

### Running All Benchmarks

To run all benchmark tests in the project:

```bash
cd server/tests
go test -run '^$' -bench . -benchmem ./...
```

- `-bench .`: This flag tells the Go tool to run all benchmark functions (those starting with `Benchmark...`).
- `-run '^$'`: Skips ordinary unit tests while running benchmarks.
- `-benchmem`: Reports bytes and allocations per operation.
- `./...`: Includes packages in this module and its subdirectories.

### Running Specific Benchmarks

You can run a specific benchmark by providing a regular expression to the `-bench` flag that matches its name. For example, to run only the `BenchmarkPut` tests:

```bash
cd server/tests
go test -run '^$' -bench '^BenchmarkPut$' -benchmem ./...
```

To run only the correctness benchmarks:

```bash
cd server/tests
go test -run '^$' -bench=Correctness -benchmem ./correctnessCheck
```

### Running Unit Tests

To run the standard correctness unit tests (e.g., edge cases and limit checks):

```bash
cd server/tests
go test ./...
```

## Directory Structure

The testing suite is split into specific directories based on their purpose:

### `stressTest/`
Contains benchmarks focused purely on performance and load testing.
- **`index_test.go`**: Contains core performance benchmarks:
  - `BenchmarkGet`
  - `BenchmarkBatchGet`
  - `BenchmarkPut`
  - `BenchmarkBatchPut`
  - `BenchmarkReadWriteMixed_90_10` (90% reads, 10% writes)
  - `BenchmarkReadWriteMixed_80_20` (80% reads, 20% writes)
  - `BenchmarkDelete`

### `correctnessCheck/`
Contains tests and benchmarks focused on data integrity and API validation.
- **`index_test.go`**: Contains benchmarks that also perform data validation:
  - `BenchmarkGet_Correctness`
  - `BenchmarkReadWriteMixed_Correctness`
  - `BenchmarkBatchGet_Correctness`
- **Controller Tests**: Files like `get_test.go`, `put_test.go`, `batchGet_test.go`, and `batchPut_test.go` contain unit tests for verifying API edge cases and limits (e.g., `TestBatchGetController_MaxBodySize`).

The workloads use `b.RunParallel` to exercise concurrent requests. To check for
data races, use Go's race detector explicitly, for example `go test -race ./...`
for unit tests or `go test -race -run '^$' -bench=Correctness ./correctnessCheck`
for correctness benchmarks. Race-detector timings are not comparable to normal
performance runs.

These benchmarks cover the in-process store, not end-to-end Unix socket or HTTP
proxy latency.
