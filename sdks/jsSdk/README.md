<div align="center">
  <img src="https://raw.githubusercontent.com/AatirNadim/getMe/main/getme-landing/public/extended-logo-rounded.png" alt="getMe Logo" style="width: 400px; max-width: 100%; margin-bottom: 20px;"/>
  
  <div style="margin-top: 10px;"><strong>JavaScript/TypeScript SDK for a High-Performance Key-Value Store</strong></div>
</div>

<!-- --- -->

## 📑 Index

- [Overview](#-overview)
- [About getMe Core Engine](#-about-getme-core-engine)
- [Server Dependency & Docker](#-server-dependency--docker)
  - [Running the Core Engine via Docker](#running-the-core-engine-via-docker)
  - [Connecting the SDK to the Core Engine](#connecting-the-sdk-to-the-core-engine)
  - [Why manage the core engine separately?](#why-manage-the-core-engine-separately)
- [Installation & Usage](#-installation--usage)
- [Current API Coverage](#current-api-coverage)
- [Tests](#tests)
- [Other Available SDKs](#-other-available-sdks)
- [Links and Resources](#-links-and-resources)
- [License](#-license)

<!-- --- -->

## 📖 Overview

The official JavaScript/TypeScript client library for the **getMe** key-value store. This SDK abstracts the underlying API calls, providing Node.js developers with a simple, strongly-typed, and idiomatic interface to interact directly with the `getMe` runtime.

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

The SDK communicates with the engine via the Unix Domain Socket (`getMe.sock`). Because the engine creates the socket in `/tmp/getMeStore/sockDir`, it is **critical** that this exact directory is bind-mounted when running the container so that your local Node.js application can reach it.

To connect your JS/TS SDK to the core engine:

1. Ensure the `getMe` server is running (either locally or via Docker with the `/tmp/getMeStore/sockDir` volume mounted).
2. Point your SDK initialization to the socket file location by setting the `GETME_SOCKET_PATH` environment variable (default: `/tmp/getMeStore/sockDir/getMe.sock`).

### Why manage the core engine separately?

Decoupling the database engine from the JavaScript logic provides several critical advantages:

- **Separate Runtime**: The storage engine manages its index and disk I/O in its own Go process. It still shares host resources unless you configure resource limits.
- **Multiple Local Clients**: Multiple Node.js processes can share one server when they can access the same Unix socket.
- **Polyglot Ecosystems**: A decoupled server can serve multiple applications simultaneously, even if those applications are built across entirely different technology stacks.

<!-- --- -->

## 💻 Installation & Usage

Install the SDK via npm, yarn, or pnpm:

```bash
npm install getme-js-sdk
# or
pnpm add getme-js-sdk
```

Next, ensure you tell the SDK where to find your locally mounted Unix socket by setting the `GETME_SOCKET_PATH` environment variable:

```bash
export GETME_SOCKET_PATH=/tmp/getMeStore/sockDir/getMe.sock
```

### Basic Example

```typescript
import { GetMeClient } from "getme-js-sdk";

const client = new GetMeClient(); // Configures HTTP over UDS using GETME_SOCKET_PATH

async function run() {
  // Store a value
  await client.put("myKey", "myValue");

  // Retrieve the value
  const value = await client.get("myKey");
  console.log("Value:", value);
}

run().catch(console.error);
```

<!-- --- -->

## Current API coverage

The client implements `get`, `getJson`, `put`, `putJson`, `delete`, `clearStore`,
`batchGet`, `batchPut`, and `batchDelete`. Requests are sent when methods are
called; constructing the client does not verify server connectivity.

`get` returns raw stored text, including JSON-looking strings such as `42` or
`{"name":"Ada"}`. `getJson<T>` parses that text once. `putJson` serializes a value
before passing it to `put`.

| Method | Core endpoint | Result |
|---|---|---|
| `batchPut(pairs)` | `POST /batch-put` | `BatchPutResult`: `successful` count and `failed` map |
| `batchGet(keys)` | `POST /batch-get` | `BatchGetResult`: `found`, `notFound`, and `errors` |
| `batchDelete(keys)` | `DELETE /batch-delete` | `BatchDeleteResult`: `successful` count and `failed` map |

The package exports these result types. Batch get/delete methods send
`{"keys":[...]}`; batch put sends an object mapping keys to string values. A batch
can partially succeed, so inspect the returned failure map.

Using the client from the basic example:

```typescript
async function runBatch() {
  const written = await client.batchPut({ key1: "value1", key2: "value2" });
  console.log(written.successful, written.failed);
  const result = await client.batchGet(["key1", "missing"]);
  console.log(result.found, result.notFound, result.errors);
  await client.batchDelete(["key1", "key2"]);
}

runBatch().catch(console.error);
```

These notes describe the source checkout; published packages can differ.

## Tests

From this SDK directory, after installing dependencies, run:

```bash
npm test
```

This builds TypeScript and runs contract tests against temporary Unix sockets.
The tests do not require a running core server.

## 📦 Other Available SDKs

While this is the JavaScript/TypeScript client, `getMe` supports multiple languages. Detailed information on all available SDKs can be found in the [Root README](https://github.com/AatirNadim/getMe/blob/main/README.md).

- [Go SDK](https://github.com/AatirNadim/getMe/tree/main/sdks/goSdk)
- [Java SDK](https://github.com/AatirNadim/getMe/tree/main/sdks/javaSdk)
- [JavaScript/TypeScript SDK (This package)](https://github.com/AatirNadim/getMe/tree/main/sdks/jsSdk)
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
