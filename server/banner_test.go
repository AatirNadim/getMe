package main

import (
	"bytes"
	"errors"
	"os"
	"regexp"
	"strings"
	"testing"
)

func TestBannerColorPreservesPlainWordmark(t *testing.T) {
	var plain, colored bytes.Buffer
	if err := writeBanner(&plain, false); err != nil {
		t.Fatal(err)
	}
	if err := writeBanner(&colored, true); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(plain.String(), "\x1b") {
		t.Fatal("plain banner contains ANSI escapes")
	}
	if !strings.Contains(plain.String(), "local-first storage server") {
		t.Fatal("banner is missing the product description")
	}
	text := regexp.MustCompile(`\x1b\[[0-9;]*m`).ReplaceAllString(colored.String(), "")
	if text != plain.String() {
		t.Fatal("colored and plain wordmarks differ")
	}
	colors := []string{
		"52;119;212", "91;158;232", "147;192;244",
		"103;232;249", "34;211;238", "34;211;238",
	}
	for i, line := range strings.Split(colored.String(), "\n")[1:7] {
		if !strings.HasPrefix(line, "\x1b[38;2;"+colors[i]+"m") || !strings.HasSuffix(line, "\x1b[0m") {
			t.Fatalf("row %d: missing landing-site color or trailing style reset", i)
		}
		if strings.Count(line, "\x1b[") != 2 {
			t.Fatalf("row %d: the entire name must share one color and style", i)
		}
	}
}

func TestBannerNameUsesMatchingOutlineFont(t *testing.T) {
	lines := strings.Split(wordmark, "\n")
	if len(lines) != 6 {
		t.Fatal("wordmark must use the same six-row font for the full name")
	}
	for _, line := range lines {
		if len(line) > 80 {
			t.Fatal("wordmark exceeds an 80-column terminal")
		}
		for _, stroke := range line {
			if stroke > 127 {
				t.Fatal("wordmark must use ASCII strokes")
			}
		}
	}
	if lines[2][36:43] != " _____ " || lines[3][36:43] != "|_____|" {
		t.Fatal("getme and the suffix must be joined by an outlined hyphen")
	}
	if !strings.Contains(lines[2][44:], "/ __/") || !strings.Contains(lines[2][44:], "| '__/") ||
		!strings.Contains(lines[3][44:], "| (_) |") || !strings.Contains(lines[3][44:], "|  __/") {
		t.Fatal("core must use the same outlined c, o, r, and e as the primary wordmark")
	}
}

func TestBannerSuffixUsesCompactLetterSpacing(t *testing.T) {
	want := []string{
		"",
		"  ___ ___  _ __ ___",
		" / __/ _ \\| '__/ _ \\",
		"| (_| (_) | | |  __/",
		" \\___\\___/|_|  \\___|",
		"",
	}
	for i, line := range strings.Split(wordmark, "\n") {
		var got string
		if len(line) > 44 {
			got = line[44:]
		}
		if got != want[i] {
			t.Errorf("suffix row %d = %q, want %q", i, got, want[i])
		}
	}
}

func TestStartupBannerSkipsRedirectedOutput(t *testing.T) {
	t.Run("file", func(t *testing.T) {
		out, err := os.CreateTemp(t.TempDir(), "output")
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = out.Close() })
		if err = printStartupBanner(out); err != nil {
			t.Fatal(err)
		}
		info, err := out.Stat()
		if err != nil {
			t.Fatal(err)
		}
		if info.Size() != 0 {
			t.Fatal("banner was written to a redirected file")
		}
	})
	t.Run("pipe", func(t *testing.T) {
		reader, writer, err := os.Pipe()
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = reader.Close() })
		if err = printStartupBanner(writer); err != nil {
			t.Fatal(err)
		}
		if err = writer.Close(); err != nil {
			t.Fatal(err)
		}
		var output bytes.Buffer
		if _, err = output.ReadFrom(reader); err != nil {
			t.Fatal(err)
		}
		if output.Len() != 0 {
			t.Fatal("banner was written to a pipe")
		}
	})
}

type failingWriter struct{ err error }

func (w failingWriter) Write([]byte) (int, error) { return 0, w.err }

func TestBannerReturnsWriteError(t *testing.T) {
	want := errors.New("output unavailable")
	if err := writeBanner(failingWriter{want}, true); !errors.Is(err, want) {
		t.Fatalf("got %v, want %v", err, want)
	}
}
