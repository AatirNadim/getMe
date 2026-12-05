# getMe Logging Infrastructure

The server's [`logger.go`](./logger.go) writes logfmt records to
`/tmp/getMeStore/dumpDir/index.log` by default. The local development stack uses
Grafana Alloy to tail those files, Loki to store them, and Grafana to query them.

This logger is separate from the shared console logger in [`utils`](../../../utils/README.md).
Call `logger.Disable()` to suppress its output, or start the server with
`-logging_disabled`. The server's `-log_to_stdout` flag writes logs to stdout
instead of the file; the configured Alloy file source does not collect stdout.

## Logging flow

![getMe logging stack](../../../utils/assets/logging_stack.png)

For a locally running server, `dumpDir` is a host directory. In the full
[`server/docker-compose.yml`](../../docker-compose.yml) stack, the server and
Alloy share the named `log-dump` volume instead. Both configurations mount the
log source at `/var/log/getme` inside Alloy.

## Components and configuration

### Grafana Alloy

- Image: `grafana/alloy:v1.11.2`.
- Configuration: [`alloy/config.alloy`](./alloy/config.alloy), mounted at
  `/etc/alloy/config.alloy`.
- Discovers `/var/log/getme/*.log`, tails the files, and parses `level`, `msg`,
  and `timeStamp` from logfmt records.
- Promotes `level` to a Loki label and uses `timeStamp` as an RFC3339 timestamp.
- Sends records to `http://grafana-loki:3100/loki/api/v1/push` with external
  labels `job="getMe-app"` and `environment="development"`.
- Exposes its HTTP interface on host port `12345`.

### Grafana Loki

- Image: `grafana/loki:3.4.2`; the supplied Compose files run one instance.
- Configuration: [`loki/config.yml`](./loki/config.yml), mounted at
  `/etc/loki/config.yml`.
- Uses a TSDB index and filesystem chunk storage under `/loki`, persisted in the
  `loki-storage` volume. HTTP port `3100` is published on the host.
- `limits_config.retention_period` is set to `24h`. The supplied file does not
  configure a retention-enabled compactor, so it does not establish automatic
  deletion of data after 24 hours. See [Loki retention configuration](https://grafana.com/docs/loki/latest/operations/storage/retention/).

### Grafana

- Image: `grafana/grafana:11.0.0`; UI at `http://localhost:3000`.
- The [provisioned Loki data source](./grafana/provisioning/datasources/loki.yml)
  connects to the Loki service. No dashboards or alerts are provisioned here.
- Settings and user-created dashboards persist in `grafana-storage`.
- The standalone logging Compose file sets `admin`/`admin` credentials and enables
  anonymous Viewer access. The full server Compose file does not set those
  environment variables.

In Grafana's **Explore** view, select Loki and query:

```logql
{job="getMe-app", level="ERROR"}
```

## How to run

From the repository root, start the local server and logging stack together:

```bash
cd server
./init-server-local.sh
```

Run the script as your regular user; it invokes the data-directory helper with
`sudo` internally. It runs the Go server in the foreground and the logging
containers in the background. Its automatic teardown is currently disabled, so
stop the logging containers separately when finished:

```bash
# From server/
docker compose -f utils/logger/docker-compose.logging.yml down
```

To run only the logging stack for an already running local server, from the
repository root:

```bash
mkdir -p /tmp/getMeStore/dumpDir
docker compose -f server/utils/logger/docker-compose.logging.yml up -d
```

Use either the standalone logging stack or the full server Compose stack. They
use the same container names and host ports and cannot run together unchanged.
