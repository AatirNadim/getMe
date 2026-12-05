<div align="center">
  <img src="https://raw.githubusercontent.com/AatirNadim/getMe/main/getme-landing/public/extended-logo-rounded.png" alt="getMe Logo" style="width: 400px; max-width: 100%; margin-bottom: 20px;"/>
</div>

# getMe MCP Server

An MCP server that exposes `getMe` key-value operations as Model Context Protocol (MCP) tools, enabling LLMs to talk to the getMe core database over **HTTP via a Unix Domain Socket (UDS)**.

<!-- mcp-name: io.github.AatirNadim/getme-mcp-server -->

## 🔗 Quick Links

- **GitHub Repository**: [AatirNadim/getMe](https://github.com/AatirNadim/getMe)
- **PyPI Package**: [getme-mcp-server](https://pypi.org/project/getme-mcp-server/)
- **Core Database Docs**: [Architecture & Deep Dive](https://github.com/AatirNadim/getMe/tree/main/server)
- **DockerHub Image**: [getme](https://hub.docker.com/r/aatir0docking/getme)
- **Blog Part I - Building getMe**: [Read here!](https://techtom.hashnode.dev/building-getme-i)
- **Blog Part II - Building getMe**: [Read here!](https://techtom.hashnode.dev/building-getme-ii)

## Using the MCP Server

The `getme-mcp-server` package is published on PyPI. For integration with MCP-compatible clients like Claude Desktop, Cursor, or the MCP Inspector, you can seamlessly run it using `uvx` or `pipx`.

### Claude Desktop Configuration

Add the following to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "getme": {
      "command": "uvx",
      "args": ["getme-mcp-server"],
      "env": {
        "GETME_SOCKET_PATH": "/tmp/getMeStore/sockDir/getMe.sock",
        "GETME_KEY_PREFIX": "agent-context:",
        "GETME_READ_ONLY": "false"
      }
    }
  }
}
```

### OpenCode Configuration

For [OpenCode V2](https://opencode.ai/docs/mcp-servers/), configure a local server
under `mcp.servers` in `opencode.json` or `opencode.jsonc`:

```json
{
  "mcp": {
    "servers": {
      "getme": {
        "type": "local",
        "command": ["uvx", "getme-mcp-server"],
        "environment": {
          "GETME_SOCKET_PATH": "/tmp/getMeStore/sockDir/getMe.sock",
          "GETME_KEY_PREFIX": "agent-context:",
          "GETME_READ_ONLY": "false"
        }
      }
    }
  }
}
```

OpenCode V1 places `getme` directly under `mcp`, without the `servers` wrapper.
Both versions use `environment` for environment variables and an array for
`command`. Claude Desktop instead uses `env` and separate `command`/`args` fields.

### Core Engine Lifecycle & Management

The MCP Server acts as a client bridge to the `getMe` database and **does not manage the lifecycle of the core engine daemon**.

A server started with the CLI's `start-server` command runs in the background
and can be stopped with `stop-server`. The local init script runs the core server
in the foreground. Docker containers follow their own lifecycle. Closing an MCP
client does not stop any separately managed core server.

## Features & Safety

- **Read-Only Mode:** Ensure LLMs don't mutate data via `GETME_READ_ONLY=true`.
- **Destructive Operation Guards:** The `clear` tool is disabled by default, ensuring agents can't accidentally drop the store.
- **Value and Batch Limits:** Validates per-value byte sizes and batch item counts, and reuses HTTP connections. It does not enforce a total serialized request-size limit.
- **Key Namespacing:** Prepend `GETME_KEY_PREFIX` to keyed operations. This avoids collisions; it is not a database authorization boundary, and `clear` still affects the entire store.
- **Tool Logging:** MCP tool logs include keys, value lengths, and batch counts rather than value payloads. This does not mask logs produced by the core server or text in returned errors.

## Configuration (Environment Variables)

Control safety rules and performance via environment variables.

- `GETME_BASE_URL` (default: `http://unix`): HTTP base URL; the transport still uses the Unix socket.
- `GETME_MAX_KEY_LENGTH` (default: `1024`): Maximum key length in characters before adding the prefix.
- `GETME_SOCKET_PATH` (default: `/tmp/getMeStore/sockDir/getMe.sock`): Path to the UNIX socket used by the core getMe daemon.
- `GETME_READ_ONLY` (default: `false`): If `true`, only `get`, `get_json`, and `batch_get` tools are registered.
- `GETME_ALLOW_CLEAR` (default: `false`): If `true` and read-only mode is off, registers `clear`, which clears the entire store regardless of the key prefix.
- `GETME_KEY_PREFIX` (default: `""`): String prefix prepended to keys (e.g., `agent1:`). Batch response keys have this prefix removed.
- `GETME_MAX_VALUE_SIZE_BYTES` (default: `5242880` / 5 MiB): Maximum UTF-8 byte length per value. This is not a total request-body limit.
- `GETME_MAX_BATCH_ITEMS` (default: `100`): Maximum items in `batch_put`, `batch_get`, or `batch_delete`.

## Best Practices

1. **Avoid Key Collisions**: Use `GETME_KEY_PREFIX`, such as `claude:`, to namespace keyed operations. Other clients can access that namespace, and `clear` is not scoped by it.
2. **Restrict Privileges**: If the agent only needs context (e.g., fetching RAG documents or reading app state), enforce `GETME_READ_ONLY=true`.
3. **Never Allow Clear**: Keep `GETME_ALLOW_CLEAR=false` (the default) in production environments to prevent catastrophic drops caused by hallucinated commands.
4. **Volume Mounts**: Make sure the environment running the MCP server has adequate read/write permissions to the `GETME_SOCKET_PATH`.

## Tools

Once connected, the LLM has access to the following operations:

- `get(key) -> str`
- `get_json(key) -> object`
- `put(key, value) -> str`
- `put_json(key, json_value) -> str`
- `delete(key) -> str`
- `clear() -> str` _(Requires `GETME_ALLOW_CLEAR=true` and read-only mode off; clears every namespace)_
- `batch_put(pairs: object) -> object`
- `batch_get(keys: list) -> object`
- `batch_delete(keys: list) -> object`

`put_json` accepts JSON objects and arrays. A string argument must itself contain
valid JSON text (for example, `'{"name":"Ada"}'`); a plain string such as `hello`
is rejected. `batch_put` maps keys to non-empty string values.

## Development & Installation

### Prereqs

- Python 3.12 or newer and `uv` installed
- `getMe` core server running and listening on the Unix socket

Local `uv` commands and both CI jobs use Python 3.12 from the committed
`.python-version` file, matching the Docker image. The package's `>=3.12`
requirement expresses its minimum Python version; it is not the CI runtime pin.

### Install from Source

```bash
cd mcp-server
uv sync
```

### Fixing VS Code "package not installed" warnings

If Pylance shows warnings like `Package "httpx" is not installed in the selected environment`, VS Code is using a different Python interpreter than the `uv` virtualenv.

- Open Command Palette → `Python: Select Interpreter`
- Select: `getMe/mcp-server/.venv/bin/python`

Select that interpreter explicitly; this checkout does not include a `.vscode/settings.json` interpreter setting.

### Run Locally

```bash
cd mcp-server
# optional override
export GETME_SOCKET_PATH=/tmp/getMeStore/sockDir/getMe.sock
uv run getme-mcp-server
```

### Docker deployment

This MCP server speaks **stdio** (JSON-RPC), so when running in Docker you must avoid allocating a TTY.

Build the image:

```bash
cd mcp-server
docker compose build
```

Run it over stdio (recommended for MCP clients):

```bash
cd mcp-server
docker compose run --rm -T getme-mcp-server
```

The compose file bind-mounts the host UDS directory:

- host: `/tmp/getMeStore/sockDir`
- container: `/tmp/getMeStore/sockDir`

So the MCP server can reach the core getMe server via `GETME_SOCKET_PATH=/tmp/getMeStore/sockDir/getMe.sock`.
