package main

import (
	"fmt"
	"io"
	"os"
	"strings"
)

const wordmark = "              _\n" +
	"   __ _  ___ | |_  _ __ ___    ___            ___ ___  _ __ ___\n" +
	"  / _` |/ _ \\| __|| '_ ` _ \\  / _ \\  _____   / __/ _ \\| '__/ _ \\\n" +
	" | (_| |  __/| |_ | | | | | ||  __/ |_____| | (_| (_) | | |  __/\n" +
	"  \\__, |\\___| \\__||_| |_| |_| \\___|          \\___\\___/|_|  \\___|\n" +
	"  |___/"

func printStartupBanner(out *os.File) error {
	info, err := out.Stat()
	if err != nil {
		return err
	}
	// Keep daemon output and collected logs free of decorative text.
	if info.Mode()&os.ModeCharDevice == 0 {
		return nil
	}
	color := os.Getenv("NO_COLOR") == "" && os.Getenv("TERM") != "dumb"
	return writeBanner(out, color)
}

func writeBanner(out io.Writer, color bool) error {
	// Blue and cyan tokens from getme-landing/app/globals.css:
	// blue-400, blue-300, blue-200, cyan-300, cyan-400.
	palette := [...]string{
		"52;119;212", "91;158;232", "147;192;244",
		"103;232;249", "34;211;238", "34;211;238",
	}
	var banner strings.Builder
	banner.WriteByte('\n')
	for i, line := range strings.Split(wordmark, "\n") {
		if color {
			fmt.Fprintf(&banner, "\x1b[38;2;%sm%s\x1b[0m\n", palette[i], line)
		} else {
			banner.WriteString(line + "\n")
		}
	}
	banner.WriteString("\n  local-first storage server\n\n")
	_, err := io.WriteString(out, banner.String())
	return err
}
