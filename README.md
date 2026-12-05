<div align="center">
  <img src="https://raw.githubusercontent.com/AatirNadim/getMe/main/getme-landing/public/extended-logo-rounded.png" alt="getMe Logo" style="width: 400px; max-width: 100%;"/>

<br/>

  <div><strong>A High-Performance Key-Value Store</strong></div>
  <br/>

[![Docker Image](https://img.shields.io/badge/Docker-Image-2496ED?logo=docker&logoColor=white&style=for-the-badge)](https://hub.docker.com/r/aatir0docking/getme)
[![Go SDK](https://img.shields.io/badge/Go_SDK-Releases-00ADD8?logo=go&style=for-the-badge)](https://github.com/AatirNadim/getMe/releases?q=gosdk&expanded=true)
[![Java SDK](https://img.shields.io/maven-central/v/io.github.aatirnadim/getme-javasdk?logo=apachemaven&logoColor=red&label=Java%20SDK&style=for-the-badge)](https://central.sonatype.com/artifact/io.github.aatirnadim/getme-javasdk)
[![JS SDK](https://img.shields.io/npm/v/getme-js-sdk?logo=npm&logoColor=CB3837&label=JS%20SDK&style=for-the-badge)](https://www.npmjs.com/package/getme-js-sdk)
[![Python SDK](https://img.shields.io/pypi/v/getme-python-sdk?logo=python&label=Python%20SDK&style=for-the-badge)](https://pypi.org/p/getme-python-sdk)
[![MCP Server](https://img.shields.io/pypi/v/getme-mcp-server?logo=modelcontextprotocol&label=MCP%20Server&style=for-the-badge)](https://pypi.org/project/getme-mcp-server/)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg?logo=gnu&style=for-the-badge)](https://www.gnu.org/licenses/agpl-3.0.html)

</div>

<!-- --- -->

## 📑 Index

- [Overview](#-overview)
- [Project Structure](#-project-structure)
- [Core Architecture](#-core-architecture)
- [Getting Started](#-getting-started)
  - [Running the Server](#running-the-server)
  - [Using the CLI](#using-the-cli)
  - [HTTP Proxy](#http-proxy)
  - [MCP Server](#mcp-server)
- [Running Benchmarks & Tests](#-running-benchmarks--tests)
- [SDKs](#-sdks)
- [License](#-license)

<!-- --- -->

## 📖 Overview

`getMe` is a persistent, local-first key-value store written in Go. Its storage package can be used in-process, while the CLI and SDKs connect to a separate server. It is inspired by the design of Bitcask and is optimized for high write throughput and low-latency reads.

It uses a log-structured storage approach, ensuring that all data is appended sequentially. It uses Unix Domain Sockets (UDS) for incredibly fast local inter-process communication, alongside several interfaces like an HTTP proxy, a CLI, and a Model Context Protocol (MCP) server for LLMs.

<!-- --- -->

## 🏗 Project Structure

This project is a monorepo containing the core storage server, multiple client interfaces, and tools.

- **[`server/`](./server/)**: The core storage daemon and engine. Implements the log-structured hash table for persistent storage. See [`server/README.md`](./server/README.md) for architectural deep-dives.
- **[`cli/`](./cli/)**: A command-line interface for interacting with the `getMe` server for testing and debugging.
- **[`sdks/`](./sdks/)**: Client libraries (`goSdk`, `javaSdk`, `jsSdk`, `pythonSdk`) to integrate `getMe` into your applications.
- **[`http-proxy-go/`](./http-proxy-go/)**: An HTTP server built using the `goSdk` that exposes the core engine's Unix Domain Socket connection over standard HTTP routes.
- **[`mcp-server/`](./mcp-server/)**: A Model Context Protocol (MCP) server that exposes the `getMe` database as tools to Large Language Models (like Claude or Cursor).
- **[`commons/`](./commons/)**: Shared code, socket paths, types, and constants used across the monorepo to ensure consistency.
- **[`utils/`](./utils/)**: Shared console logger. The Loki + Alloy + Grafana configuration lives in [`server/utils/logger/`](./server/utils/logger/).

> **Spotlight:** The curated inner docs are the quickest way to understand the system end-to-end. Start with [`server/README.md`](./server/README.md) for architecture fundamentals, then explore the `cli` and `mcp-server` modules for integrations.

<!-- --- -->

## 🧠 Core Architecture

The storage engine relies on a few core principles:

- **Log-Structured Storage**: All data is written to an append-only log file. This makes writes extremely fast as it avoids slow, random disk I/O.
- **In-Memory Hash Index**: A hash table maps each key to its segment and record offset. Reads use that location to read the record header and contents through an open file handle.
- **Compaction**: Segment rotation can trigger a background worker that consolidates the latest records within a group of inactive segments to reclaim space.
- **Fast Local Transport**: Communication is done predominantly via Unix Domain Sockets, avoiding standard TCP overhead locally.

<!-- --- -->

## 🚀 Getting Started

### Running the Server

The repository ships with helper scripts to bootstrap the environment.

The commands below start from the repository root in separate terminals. Go
modules require Go 1.23.1 or newer. The full server setup also requires Docker
with Docker Compose and a Unix-like environment supporting Unix domain sockets.

#### Option A: Local binaries + logging stack

Switch to the server module and run the local init script:

```bash
cd server
./init-server-local.sh
```

This script builds the Go binary into `server/dist/`, prepares data/log/socket directories, and starts the Loki + Alloy + Grafana logging stack via Docker Compose before launching the server in the foreground.

> **Warning:** **Do not prefix this script with `sudo`**. It will invoke elevated privileges internally where needed. Using `sudo` at the top level causes permission errors for local development.

#### Option B: Full Docker Compose stack

From the repository root, prepare the socket directory and launch Compose:

```bash
cd server
mkdir -p /tmp/getMeStore/sockDir
export currentUserId=$(id -u)
export currentGroupId=$(id -g)
docker compose up -d --build
```

Compose builds the all-in-one image (storage server, HTTP proxy, and CLI) and
starts Loki, Alloy, and Grafana alongside it. Its HTTP proxy port is not published
by this Compose file; host clients can use the bind-mounted Unix socket. Run
`docker compose down` from `server/` to stop the stack.

The commands above bypass `init-server-docker.sh`, which currently has an
unclosed shell function and fails Bash syntax validation.

### Using the CLI

Interact directly with the local server:

```bash
cd cli
go run . put mykey "hello world"
go run . get mykey
go run . delete mykey
```

### HTTP Proxy

If you want standard HTTP REST endpoints instead of Unix Sockets, run the Go HTTP proxy:

```bash
cd http-proxy-go
go run main.go -port 8080
```

This will allow you to run `curl http://localhost:8080/get?key=mykey`.

The proxy requires a running core server. Its routes are `/get`, `/put`,
`/delete`, `/batchGet`, `/batchPut`, `/batchDelete`, and `/clear`. The core socket
API instead uses hyphenated batch routes and `/clearStore`; see the
[server API table](./server/README.md#http-api-over-the-socket).

### MCP Server

`getMe` can be used by LLM clients (like Claude Desktop) through the Model Context Protocol.

```bash
cd mcp-server
uv run getme-mcp-server
```

(See [`mcp-server/README.md`](./mcp-server/README.md) for configuration and integration instructions).

<!-- --- -->

## 📊 Running Benchmarks & Tests

Run `go test ./...` from each module you want to check, for example `server/`,
`cli/`, or `sdks/goSdk/`. The repository root has a `go.work`, but no root
`go.mod`; root-level `go test ./...` does not cover the workspace.

Controller tests and storage benchmarks are in the separate `server/tests`
module. Proxy handler tests are in `http-proxy-go/tests`. Parent-module tests do
not recurse into these nested modules.

```bash
# From the repository root
(cd server/tests && go test ./...)
(cd http-proxy-go/tests && go test ./...)
(cd server/tests && go test -run '^$' -bench . -benchmem ./...)
```

For builds and tests without the local workspace, set `GOWORK=off` and run each
module separately. See the [test suite README](./server/tests/README.md).

<!-- --- -->

## 📦 SDKs

SDKs are available across different languages. Find them in the `sdks/` directory:

- [**Go SDK**](./sdks/goSdk/)
- [**JavaScript / TypeScript SDK**](./sdks/jsSdk/)
- [**Python SDK**](./sdks/pythonSdk/)
- [**Java SDK**](./sdks/javaSdk/)

All SDKs use HTTP over the Unix domain socket and cover the seven core endpoints.
Method names, JSON helpers, and configuration names differ; see the
[SDK API coverage](./sdks/README.md#current-api-coverage).

**SDK releases:** GitHub Actions calculates versions from a `major`, `minor`, or
`patch` input and pushes release tags without merging version changes back into
`main`. Do not manually bump SDK versions in PRs. See the
[release workflow details](./sdks/README.md#advanced-release--versioning-architecture).

<!-- --- -->

## 📄 License

This project is licensed under the GNU Affero General Public License v3.0 (AGPLv3) - see the [LICENSE](LICENSE) file for details.
