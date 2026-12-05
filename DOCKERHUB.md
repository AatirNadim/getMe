<div align="center">
  <img src="https://raw.githubusercontent.com/AatirNadim/getMe/main/getme-landing/public/extended-logo-rounded.png" alt="getMe Logo" style="width: 400px; max-width: 100%; margin-bottom: 20px;"/>

  <div style="margin-top: 10px;"><strong>Container Images for a High-Performance Key-Value Store</strong></div>
</div>

<!-- --- -->

## 📑 Index

- [Overview](#-overview)
- [Available Docker Images](#-available-docker-images)
- [All-in-One Container (HTTP Proxy, CLI, Server)](#-all-in-one-container-http-proxy-cli-server)
  - [Quick Start](#quick-start)
  - [Using the Built-in CLI](#using-the-built-in-cli)
  - [Docker Compose Example](#docker-compose-example)
- [MCP Server Container](#-mcp-server-container)
- [Core Server Only Container](#-core-server-only-container)
- [Volumes and Persistence](#-volumes-and-persistence)
- [Security & Customization](#-security--customization)
- [Links](#-links)

<!-- --- -->

## 📖 Overview

`getme` is a persistent, local-first, log-structured key-value store optimized for high write throughput and low-latency reads.

This document covers the different containerized environments available for `getme`, allowing you to run the database seamlessly across various setups.

<!-- --- -->

## 📦 Available Docker Images

`getme` provides multiple Docker architectures depending on your use case:

1. **`ContainerFile` (All-in-one)**: Packages the Core Server, HTTP Proxy, and CLI into a single lightweight image.
2. **`ContainerFile.server` (Core Engine)**: Runs *only* the core storage engine over Unix Domain Sockets (UDS).
3. **`mcp-server/Dockerfile`**: A specialized Python-based container exposing the `getme` database as tools for Large Language Models using the Model Context Protocol.

<!-- --- -->

## 🚀 All-in-One Container (HTTP Proxy, CLI, Server)

Built from the `ContainerFile`, this is the standard image. It runs the storage engine internally and exposes it over port `8080` via the HTTP proxy, alongside pre-installing the CLI.

### Quick Start

From the repository root, build the image, then expose the HTTP proxy and persist the data directory:

```bash
docker build --build-arg UID="$(id -u)" --build-arg GID="$(id -g)" -t getme -f ContainerFile .
docker run -d \
  --name getme-store \
  -p 8080:8080 \
  -v getme_data:/var/lib/getMeStore/dataDir \
  -v getme_tmp:/tmp/getMeStore \
  getme
```

### Using the Built-in CLI

The image includes `/usr/local/bin/getMe-cli`. Call it directly with `docker exec`:

```bash
# Set a value
docker exec getme-store /usr/local/bin/getMe-cli put mykey 'hello world'

# Get a value
docker exec getme-store /usr/local/bin/getMe-cli get mykey
```

An interactive shell also loads the `getme-cli` alias, but direct binary calls do
not require a TTY or shell configuration.

### Docker Compose Example

After building the local `getme` image above, use a `docker-compose.yml`:

```yaml
services:
  getme:
    image: getme
    container_name: getme-store
    ports:
      - "8080:8080"
    volumes:
      - getme_data:/var/lib/getMeStore/dataDir
      - getme_tmp:/tmp/getMeStore
    restart: unless-stopped

volumes:
  getme_data:
  getme_tmp:
```

<!-- --- -->

## 🤖 MCP Server Container

If you are using `getme` with an LLM agent (like Claude Desktop or Cursor), deploy the MCP server container defined in `mcp-server/Dockerfile`.

This container requires access to the Unix Domain Socket file of the running `getme` server.

```bash
cd mcp-server
docker compose run --rm -T getme-mcp-server
```

This communicates over standard I/O (JSON-RPC) avoiding TTY allocation (`-T`). Note that it mounts `/tmp/getMeStore/sockDir` from the host.

<!-- --- -->

## ⚡ Core Server Only Container

If you only need the storage engine over HTTP on a Unix socket, build `ContainerFile.server`. This image has no TCP proxy or bundled CLI.

```bash
mkdir -p /tmp/getMeStore/sockDir
docker build --build-arg UID="$(id -u)" --build-arg GID="$(id -g)" -t getme.server -f ContainerFile.server .
docker run -d \
  --name getme-engine \
  -v getme_data:/var/lib/getMeStore/dataDir \
  -v /tmp/getMeStore/sockDir:/tmp/getMeStore/sockDir \
  getme.server
```
**Crucial:** `/tmp/getMeStore/sockDir` MUST be bind-mounted so external processes (SDKs) can reach the `getMe.sock`.

<!-- --- -->

## 💾 Volumes and Persistence

The directories have different roles; only the data volume is required for database persistence when replacing a container:

- `/var/lib/getMeStore/dataDir`: The primary directory where the log-structured segments (database files) are stored.
- `/tmp/getMeStore/sockDir`: Contains the runtime Unix socket. Bind-mount it to the host when host SDKs or the MCP server need access. A named `getme_tmp` volume alone does not expose it at a host filesystem path.
- `/tmp/getMeStore/dumpDir`: Application logs. Persist or share it only if you need log retention or collection.

<!-- --- -->

## 🛡️ Security & Customization

The final stages of `ContainerFile` and `ContainerFile.server` run as the non-root `appuser`. The separate MCP Dockerfile has no `USER` directive and uses its base image's default user.

During the multi-stage build processes, an unprivileged user named `appuser` (along with `appgroup`) is created. The core and all-in-one images assign their built-in data directories to `appuser:appgroup` (default UID/GID 1000). Host bind mounts and existing volumes retain their existing ownership. The shared socket directory must be writable by the server user.

You can override the default UID and GID during the build phase using `build-args` if your environment requires specific user ID mappings to avoid local permission issues:

```bash
docker build --build-arg UID=2000 --build-arg GID=2000 -t getme -f ContainerFile .
```

<!-- --- -->

## 🔗 Links

- **GitHub Repository**: [**Visit here!**](https://github.com/AatirNadim/getMe)
- **Blog Part I - Building getme**: [**Read here!**](https://techtom.hashnode.dev/building-getme-i)
- **Blog Part II - Building getme**: [**Read here!**](https://techtom.hashnode.dev/building-getme-ii)
- **SDKs Available**: [Go](https://github.com/AatirNadim/getMe/releases?q=gosdk&expanded=true), [Java](https://central.sonatype.com/artifact/io.github.aatirnadim/getme-javasdk), [JavaScript](https://www.npmjs.com/package/getme-js-sdk), [Python](https://pypi.org/p/getme-python-sdk)
