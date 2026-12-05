# getMe Storage Server

The Go server exposes a Bitcask-inspired, log-structured key-value store over HTTP
on a Unix domain socket. The default socket is
`/tmp/getMeStore/sockDir/getMe.sock`.

## Running locally

From this directory, run `./init-server-local.sh` as your regular user. It builds
`dist/getMeMod`, prepares directories, starts the logging containers with Docker
Compose, and runs the server in the foreground. Go 1.23.1 or newer and Docker
Compose are required. The data-directory helper invokes `sudo` internally;
**do not run the init script with `sudo`**.

The executable prints a `getme-core` banner when stdout is a terminal. Set
`NO_COLOR=1` or `TERM=dumb` for plain text. Piping stdout omits the banner.
Run `go run . -h` to preview the banner and flags without starting the server.

Default paths are defined in [`store/utils/constants/index.go`](./store/utils/constants/index.go):

| Purpose | Path |
|---|---|
| Segment files | `/var/lib/getMeStore/dataDir/segments` |
| Compaction staging | `/var/lib/getMeStore/dataDir/compactedSegments` |
| Application log | `/tmp/getMeStore/dumpDir/index.log` |

For container setup, see the [root README](../README.md#option-b-full-docker-compose-stack).
For log collection and Grafana, see the [logging README](./utils/logger/README.md).

## Architecture

- [`store/store.go`](./store/store.go) exposes `Put`, `Get`, `Delete`, `BatchPut`,
  `BatchGet`, `BatchDelete`, and `Clear`, and applies compaction results.
- [`store/core/hashTable.go`](./store/core/hashTable.go) holds a mutex-protected
  map from keys to segment ID, entry offset, timestamp, and value size.
- [`store/core/segment.go`](./store/core/segment.go) appends records and reads
  them through open file handles using `ReadAt`.
- [`store/core/segmentManager.go`](./store/core/segmentManager.go) loads segments,
  rebuilds the index, rotates segments, and coordinates compaction.
- [`store/core/compactedSegmentManager.go`](./store/core/compactedSegmentManager.go)
  writes replacement segments in the staging directory.
- [`src/`](./src/) creates the socket, registers routes, and handles HTTP requests.

### Record format and persistence

[`Entry`](./store/core/entry.go) serializes a 16-byte header followed by key and
value bytes. The header contains an 8-byte nanosecond timestamp, a 4-byte key
length, and a 4-byte value length, all in little-endian order. There is no CRC
field. A zero value length represents a deletion tombstone; use non-empty values.

On startup, the manager scans the main segment files to rebuild the in-memory
index, then removes tombstones from the index. Writes use file `Write` calls
without an explicit `fsync`, so an acknowledged write is not a guarantee of
durability across a power loss. Batch writes are chunked and may partially
succeed; they are not transactions.

### Write and read paths

The diagram shows successful single-key operations. HTTP controllers call the
same store methods. `BatchPut` instead serializes entries into buffers of up to
64 KiB before flushing them through `SegmentManager.FlushBuffer` (an individual
large entry can exceed this buffer target).

![getMe core server flow](../utils/assets/core_server_uml.png)

A read may retry its index lookup if compaction removed the original segment.
It does not reopen a file on every request or guarantee a single disk seek.

### Compaction

Compaction is triggered during segment rotation when the segment count exceeds
10. It selects up to five inactive segments and runs in the background, with one
compaction worker allowed at a time. Segment size and entry-count targets are
100 KiB and 10,000 entries; single-record writes can cross the size target before
the next rotation.

The worker builds an index of the latest records **within the selected segments**,
including tombstones. It does not filter each record against the live global
index before copying. The store later merges the result using timestamp and
location ordering, removes indexed tombstones, and asks the manager to delete
the old files. Moving files, merging the index, and deleting files are separate
steps, not one atomic filesystem transaction.

## HTTP API over the socket

Routes are registered in [`src/muxHandler.go`](./src/muxHandler.go). Values are
strings; JSON helpers in clients serialize JSON documents into those strings.

| Method | Route | Input |
|---|---|---|
| GET | `/get` | `?key=...` |
| POST | `/put` | `{"key":"mykey","value":"hello"}` |
| DELETE | `/delete` | `?key=...` |
| DELETE | `/clearStore` | No body; clears the entire store |
| POST | `/batch-put` | `{"key1":"value1","key2":"value2"}` |
| POST | `/batch-get` | `{"keys":["key1","key2"]}` |
| DELETE | `/batch-delete` | `{"keys":["key1","key2"]}` |

For example, with the server running:

```bash
curl --unix-socket /tmp/getMeStore/sockDir/getMe.sock -H 'Content-Type: application/json' -d '{"key":"mykey","value":"hello"}' http://unix/put
curl --unix-socket /tmp/getMeStore/sockDir/getMe.sock 'http://unix/get?key=mykey'
```

The optional TCP HTTP proxy has different batch and clear route names; see its
setup in the [root README](../README.md#http-proxy).

## Tests

Run `go test ./...` here for this module. Controller tests and engine benchmarks
are in the separate [`tests` module](./tests/README.md), so run them there too.
