<div align="center">
  <img src="https://raw.githubusercontent.com/AatirNadim/getMe/main/getme-landing/public/extended-logo-rounded.png" alt="getMe Logo" style="width: 400px; max-width: 100%; margin-bottom: 20px;"/>
</div>

# getMe SDKs

This directory provides Software Development Kits (SDKs) for interacting with the `getMe` storage server from different programming languages. These SDKs abstract away the underlying API calls over Unix Domain Sockets, offering a simple, idiomatic interface for developers.

## Purpose

The goal of the SDKs is to make it easy to integrate `getMe` into various applications by providing a native, language-specific client library.

## Available SDKs

This project contains SDKs for the following languages:

- **[Go](./goSdk/)**: A native Go client for `getMe`.
- **[Java](./javaSdk/)**: A Java client, built with Gradle.
- **[JavaScript/TypeScript](./jsSdk/)**: A client library for Node.js environments.
- **[Python](./pythonSdk/)**: A Python client.

Each SDK directory contains its own source code, build files, and dependencies, making them independent and easy to package and distribute.

## Transport and configuration

All clients send HTTP requests over a Unix domain socket. They require a running
core server on the same host or in a container with a shared socket directory.
The default path is `/tmp/getMeStore/sockDir/getMe.sock`.

| Client | Socket configuration |
|---|---|
| Go | `GetMeClient.Init()` loads `.env`. If that file exists, `SOCKET_PATH` must be set. If it is absent, the default path is used, even if the process environment defines `SOCKET_PATH`. |
| JavaScript/TypeScript | `GETME_SOCKET_PATH` environment variable, or the default path |
| Python | `GETME_SOCK_PATH` environment variable (also loaded from `.env`), or the default path |
| Java | Spring property `getme.store.socket-path`; set it explicitly in the consuming application |

## Current API coverage

These notes describe the source in this checkout; a published release can differ.
Values are strings. JSON helpers serialize documents into strings before storage.
Batch writes can partially succeed and are not transactions.

| SDK | Implemented methods |
|---|---|
| Go | `Get`, `GetJSON`, `Put`, `PutJSON`, `Delete`, `ClearStore`, and batch get/put/delete methods. Batch methods accept JSON file paths or typed payloads via the `ForPayload` variants. |
| JavaScript/TypeScript | `get`, `getJson`, `put`, `putJson`, `delete`, `clearStore`, `batchGet`, `batchPut`, `batchDelete`. Batch methods return typed result objects. `get` preserves the stored text; `getJson` parses it once. |
| Python | `get`, `get_json`, `put`, `put_json`, `delete`, `clearStore`, `batch_get`, `batch_put`, `batch_delete`. Single writes return the core's plain-text confirmation; batch methods return parsed result dictionaries. |
| Java | Reactive `GetMeService` methods returning Reactor `Mono` values: `get`, `put`, `delete`, `batchGet`, `batchPut`, `batchDelete`, `clearStore`. `batchGet` accepts a key list or a local JSON file path. No JSON convenience methods are implemented. |

All four SDKs cover the seven core endpoints: `GET /get`, `POST /put`,
`DELETE /delete`, `DELETE /clearStore`, `POST /batch-put`, `POST /batch-get`,
and `DELETE /batch-delete`. See the
[server API table](../server/README.md#http-api-over-the-socket) for payloads.

Batch reads return `found`, `notFound`, and `errors`. Batch writes and deletes
return `successful` and `failed`. Java's existing `getErrors()` accessor on
`BatchPutResult` and `BatchDeleteResult` maps to the wire field `failed`, preserving
its public accessor name. A successful HTTP response can still contain per-key
failures; inspect the batch result.

## Testing SDKs

Run commands from the respective SDK directory after installing its dependencies:

| SDK | Command |
|---|---|
| Go | `go test ./...` (build check; this module currently has no unit tests) |
| JavaScript/TypeScript | `npm test` (builds TypeScript and runs Unix-socket contract tests) |
| Python | `PYTHONPATH=src python -m unittest discover -s tests -v` |
| Java | `./gradlew test` with Java 21 available |

The Python tests mock HTTP responses. JavaScript tests use temporary Unix sockets;
Java tests use a local HTTP test server. These contract tests do not require the
core daemon or access to a production store.

## Advanced Release & Versioning Architecture

Release workflows calculate the next version from module-prefixed Git tags and a
manual `major`, `minor`, or `patch` input. They push release tags without merging
version changes into `main`.

For JavaScript, Python, and Java:

1. The language workflow checks that it is running from `main` and verifies a build.
2. [`reusable-sdk-release.yml`](../.github/workflows/reusable-sdk-release.yml)
   calculates a tag such as `sdks/pythonSdk/v0.1.0` and edits the SDK configuration
   files on disk in the CI checkout.
3. It detaches HEAD, commits staged version changes if needed, and pushes only
   the release tag.
4. [`reusable-release-drafter.yml`](../.github/workflows/reusable-release-drafter.yml)
   creates a GitHub Release with a path-scoped changelog. Despite its filename,
   it does not pass `--draft` to `gh release create`, so the release is published.
5. The language workflow checks out that tag, builds, and publishes to npm,
   PyPI, or Maven Central.

The language workflows are
[`publish-js-sdk.yml`](../.github/workflows/publish-js-sdk.yml),
[`publish-python-sdk.yml`](../.github/workflows/publish-python-sdk.yml), and
[`publish-java-sdk.yml`](../.github/workflows/publish-java-sdk.yml). Build
verification is not a guarantee that every SDK method is covered by tests; the
Java workflow explicitly skips tests.

Go uses a separate
[`release-go-sdk.yml`](../.github/workflows/release-go-sdk.yml). It calculates
versions for `utils`, `commons`, and `sdks/goSdk`, removes local replacement
paths from the release configurations, updates dependency versions, and tags a
detached commit. It then checks remote module resolution and creates the Go SDK
GitHub Release. Go modules are distributed through repository tags, rather than
an npm/PyPI/Maven publication step.

Do not manually bump SDK versions in pull requests; the release workflows manage
those changes.
