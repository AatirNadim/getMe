# getMe Utilities

This Go module contains [`logger.go`](./logger.go), a console logger used by the
CLI and shared HTTP helpers. The package name is `utils`; its functions write
ANSI-colored messages to stdout.

```go
import "github.com/AatirNadim/getMe/utils"

utils.Info("Client initialized")
utils.Error("Request failed: ", err)
```

Available functions are `Info`, `Warn`, `Error`, `Success`, and `Debug`. This
logger has no level filter, file output, or global enable/disable switch.

The server's file-backed logfmt logger and Loki/Alloy/Grafana configuration live
in [`server/utils/logger`](../server/utils/logger/README.md).

Shared transport routes and types live in [`commons`](../commons/). Storage
constants such as `DefaultMaxSegmentSize`, `ThresholdForCompaction`, and
`MaxChunkSize` live in
[`server/store/utils/constants/index.go`](../server/store/utils/constants/index.go).
There is no `utils/constants` or `utils/logger` subpackage in this module.

The `assets` directory contains the original architecture diagram images used
in the [server README](../server/README.md#architecture) and
[logging README](../server/utils/logger/README.md#logging-flow).
