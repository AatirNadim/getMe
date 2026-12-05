<div align="center">
  <img src="https://raw.githubusercontent.com/AatirNadim/getMe/main/getme-landing/public/extended-logo-rounded.png" alt="getMe Logo" style="width: 400px; max-width: 100%; margin-bottom: 20px;"/>
  
  <div style="margin-top: 10px;"><strong>Java SDK for a High-Performance Key-Value Store</strong></div>
</div>

<!-- --- -->

## 📑 Index

- [Overview](#-overview)
- [About getMe Core Engine](#-about-getme-core-engine)
- [Server Dependency & Docker](#-server-dependency--docker)
  - [Running the Core Engine via Docker](#running-the-core-engine-via-docker)
  - [Connecting the SDK to the Core Engine](#connecting-the-sdk-to-the-core-engine)
  - [Why manage the core engine separately?](#why-manage-the-core-engine-separately)
- [Build and API Coverage](#build-and-api-coverage)
- [Other Available SDKs](#-other-available-sdks)
- [Links and Resources](#-links-and-resources)
- [License](#-license)

<!-- --- -->

## 📖 Overview

The official Java client library for the **getMe** key-value store. This SDK abstracts the underlying API calls, providing Java developers with a simple, idiomatic interface to interact directly with the `getMe` runtime.

<!-- --- -->

## 🧠 About getMe Core Engine

`getMe` is a persistent, local-first key-value store written in Go. It is heavily inspired by the design of Bitcask and is optimized for high write throughput and low-latency reads.

The engine runs on a few core principles:

- **Log-Structured Storage**: All data is written to an append-only log file, maximizing write speed by avoiding slow, random disk I/O.
- **In-Memory Hash Index**: A hash table is maintained in memory mapping each key to its exact on-disk location, allowing direct record reads without scanning the log.
- **Compaction**: A background worker triggered during segment rotation consolidates records from inactive segments.
- **Batch Operations**: Batch writes buffer multiple entries per request. Inspect the result for per-key failures.

For a deep dive into the architecture, please refer to the [Root README](https://github.com/AatirNadim/getMe/blob/main/README.md) and the [Server README](https://github.com/AatirNadim/getMe/blob/main/server/README.md).

<!-- --- -->

## 🚀 Server Dependency & Docker

**Important:** This SDK acts merely as a client. The `getMe` core server engine **must** be running independently for this library to function. The SDK interacts with the Core Engine through a Unix Domain Socket (UDS).

### Running the Core Engine via Docker

From this SDK directory in a repository checkout, build the core-only image with
IDs matching your host user, then share the socket directory:

```bash
mkdir -p /tmp/getMeStore/sockDir
docker build --build-arg UID="$(id -u)" --build-arg GID="$(id -g)" -t getme.server -f ../../ContainerFile.server ../..
docker run -d --name getme-engine -v getme_data:/var/lib/getMeStore/dataDir -v /tmp/getMeStore/sockDir:/tmp/getMeStore/sockDir getme.server
```

The socket directory must be writable by the container user. Existing bind mounts
and data volumes retain their ownership; build arguments do not change them.
See the [core container guide](https://github.com/AatirNadim/getMe/blob/main/DOCKERHUB_SERVER.md)
for image details. The transport is HTTP over UDS, with no TCP port required.

### Connecting the SDK to the Core Engine

The SDK communicates with the engine via the Unix Domain Socket (`getMe.sock`). Because the engine creates the socket in `/tmp/getMeStore/sockDir`, it is **critical** that this exact directory is bind-mounted when running the container so that your local Java application can reach it.

To connect your Java SDK to the core engine:

1. Ensure the `getMe` server is running (either locally or via Docker with the `/tmp/getMeStore/sockDir` volume mounted).
2. Configure the consuming Spring application's `application.properties`:

   ```properties
   getme.store.socket-path=/tmp/getMeStore/sockDir/getMe.sock
   ```

   The client uses this Spring property; it does not read `GETME_SOCKET_PATH`
   directly. Set it explicitly rather than relying on bundled example properties.

### Why manage the core engine separately?

Decoupling the database engine from the Java logic provides several critical advantages:

- **Separate Runtime**: The storage engine manages its index and disk I/O in its own Go process. It still shares host resources unless you configure resource limits.
- **Multiple Local Clients**: Multiple Java processes can share one server when they can access the same Unix socket.
- **Polyglot Ecosystems**: A decoupled server can serve multiple applications simultaneously, even if those applications are built across entirely different technology stacks.

<!-- --- -->

## Build and API coverage

This is a Spring Boot/WebFlux client using Java 21 and Reactor `Mono` results.
From this directory, run `./gradlew build` to build and test it.

`GetMeService` implements `get`, `put`, `delete`, `batchGet`, `batchPut`,
`batchDelete`, and `clearStore`. Reactive requests execute when subscribed to.
There are no JSON convenience methods.

| Method | Core request |
|---|---|
| `get(key)` | `GET /get?key=...` |
| `put(key, value)` | `POST /put` with string fields `key` and `value` |
| `delete(key)` | `DELETE /delete?key=...` |
| `batchGet(List<String> keys)` | `POST /batch-get` with `{"keys":[...]}` |
| `batchGet(String jsonPath)` | Reads a local JSON file containing `{"keys":[...]}`, then posts it to `/batch-get` |
| `batchPut(String jsonPayload)` | `POST /batch-put` with a serialized object mapping keys to string values |
| `batchDelete(String jsonPayload)` | `DELETE /batch-delete` with a serialized `{"keys":[...]}` object |
| `clearStore()` | `DELETE /clearStore`; clears the entire store |

The file-path `batchGet` overload reads on Reactor's bounded elastic scheduler.
The core server never receives a local file path. Both overloads execute when
subscribed to.

`BatchGetResult` exposes `getFound()`, `getNotFound()`, and `getErrors()`.
`BatchPutResult` and `BatchDeleteResult` expose `getSuccessful()` and
`getErrors()`. For those two write results, Jackson maps `getErrors()` to the
core's JSON field `failed`, preserving the existing Java accessor. Check the
failure map even when the HTTP request succeeds.

Run `./gradlew test` for the contract tests. They use a local HTTP test server
and temporary input files, and do not require a running core daemon.

These notes describe the source checkout; published packages can differ. See the
[SDK API table](https://github.com/AatirNadim/getMe/blob/main/sdks/README.md#current-api-coverage).

## 📦 Other Available SDKs

While this is the Java client, `getMe` supports multiple languages. Detailed information on all available SDKs can be found in the [Root README](https://github.com/AatirNadim/getMe/blob/main/README.md).

- [Go SDK](https://github.com/AatirNadim/getMe/tree/main/sdks/goSdk)
- [Java SDK (This package)](https://github.com/AatirNadim/getMe/tree/main/sdks/javaSdk)
- [JavaScript/TypeScript SDK](https://github.com/AatirNadim/getMe/tree/main/sdks/jsSdk)
- [Python SDK](https://github.com/AatirNadim/getMe/tree/main/sdks/pythonSdk)

<!-- --- -->

## 🔗 Links and Resources

Below is a comprehensive list of resources and documentation linked throughout the `getMe` ecosystem:

- **[getMe Root Repository](https://github.com/AatirNadim/getMe)**
- **[Root README](https://github.com/AatirNadim/getMe/blob/main/README.md)**
- **[DockerHub README](https://github.com/AatirNadim/getMe/blob/main/DOCKERHUB.md)**
- **[Server Engine Source](https://github.com/AatirNadim/getMe/tree/main/server)**
- **[AGPLv3 License](https://github.com/AatirNadim/getMe/blob/main/LICENSE)**

### Engineering Blog Series

- **[Building getMe - Part I](https://techtom.hashnode.dev/building-getme-i)**
- **[Building getMe - Part II](https://techtom.hashnode.dev/building-getme-ii)**

<!-- --- -->

## 📄 License

This project is licensed under the GNU Affero General Public License v3.0 (AGPLv3) - see the [LICENSE](https://github.com/AatirNadim/getMe/blob/main/LICENSE) file for details.
