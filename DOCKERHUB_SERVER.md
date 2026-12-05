<div align="center">
  <img src="https://raw.githubusercontent.com/AatirNadim/getMe/main/getme-landing/public/extended-logo-rounded.png" alt="getMe Logo" style="width: 400px; max-width: 100%; margin-bottom: 20px;"/>

  <div style="margin-top: 10px;"><strong>Core Engine Container for a High-Performance Key-Value Store</strong></div>
</div>

<!-- --- -->

## 📑 Index

- [Overview](#-overview)
- [Image Architecture](#-image-architecture)
- [Quick Start](#-quick-start)
- [Volumes and Persistence](#-volumes-and-persistence)
- [Security & Customization](#-security--customization)
- [Links](#-links)

<!-- --- -->

## 📖 Overview

`getme` is a persistent, local-first, log-structured key-value store optimized for high write throughput and low-latency reads.

This specific Docker image (`getme.server`) runs **only** the core storage engine. It is designed for maximum performance and minimal footprint, serving HTTP over Unix Domain Sockets (UDS), with no TCP listener.

If you need the HTTP proxy and built-in CLI, please use our All-in-One image instead.

<!-- --- -->

## 🏗 Image Architecture

This image is built using a highly optimized multi-stage Docker build process defined in `ContainerFile.server`:

1. **Build Stage (`golang:1.23.1-alpine`)**: Compiles the core engine from source, including only the `server`, `utils`, and `commons` modules.
2. **Final Stage (`alpine:latest`)**: The statically linked `getMe` binary is copied into a clean, minimal Alpine Linux base image. This keeps the final image size incredibly small and reduces the attack surface. The getMe CLI and HTTP proxy are not included; Alpine's base utilities remain available.

<!-- --- -->

## 🚀 Quick Start

Because this container communicates via a Unix Domain Socket, you **must** bind-mount the socket directory so that external applications (like your app using one of our SDKs) can connect to the database.

```bash
# From the repository root
mkdir -p /tmp/getMeStore/sockDir
docker build --build-arg UID="$(id -u)" --build-arg GID="$(id -g)" -t getme.server -f ContainerFile.server .
docker run -d \
  --name getme-engine \
  -v getme_data:/var/lib/getMeStore/dataDir \
  -v /tmp/getMeStore/sockDir:/tmp/getMeStore/sockDir \
  getme.server
```

**Crucial:** The `-v /tmp/getMeStore/sockDir:/tmp/getMeStore/sockDir` mapping allows the internal `getMe.sock` file created by the engine to be accessible by other processes running on the host machine.

<!-- --- -->

## 💾 Volumes and Persistence

Use a data volume to preserve the database when replacing the container. The socket and log directories serve separate purposes:

- `/var/lib/getMeStore/dataDir`: The primary directory where the log-structured segments (database files) are stored.
- `/tmp/getMeStore/sockDir`: Bind-mount this directory for host clients to access the runtime socket; it is not persistent database data.
- `/tmp/getMeStore/dumpDir`: Application logs; a volume is optional unless you need to retain or collect them.

<!-- --- -->

## 🛡️ Security & Customization

The final image runs as the non-root `appuser` (default UID/GID 1000).

During the build process, an unprivileged user named `appuser` (along with `appgroup`) is created. The binary executes under this user. Built-in data directories belong to `appuser:appgroup`, but bind mounts and existing data volumes retain their previous ownership. The host socket directory must be writable by the container user; the quick start builds with the host UID/GID for that reason.

You can override the default UID and GID during the build phase using `build-args` if your environment requires specific user ID mappings to avoid local permission conflicts:

```bash
docker build --build-arg UID=2000 --build-arg GID=2000 -t getme.server -f ContainerFile.server .
```

<!-- --- -->

## 🔗 Links

- **GitHub Repository**: [**Visit here!**](https://github.com/AatirNadim/getMe)
- **Blog Part I - Building getme**: [**Read here!**](https://techtom.hashnode.dev/building-getme-i)
- **Blog Part II - Building getme**: [**Read here!**](https://techtom.hashnode.dev/building-getme-ii)
- **SDKs Available**: [Go](https://github.com/AatirNadim/getMe/releases?q=gosdk&expanded=true), [Java](https://central.sonatype.com/artifact/io.github.aatirnadim/getme-javasdk), [JavaScript](https://www.npmjs.com/package/getme-js-sdk), [Python](https://pypi.org/p/getme-python-sdk)
