package main

import (
	"testing"
	"time"
)

// A window that never shows up is opened once more, and only once. One that did show up is left alone.
func TestLateWindow(t *testing.T) {
	was, was2 := lateEnded, lateOpen
	lateEnded, lateOpen = 100*time.Millisecond, 1500*time.Millisecond
	defer func() { lateEnded, lateOpen = was, was2 }()
	for name, c := range map[string]struct {
		seen, ended bool
		want        int32
	}{"swallowed": {false, true, 1}, "open but empty": {false, false, 1}, "all well": {true, false, 0}} {
		t.Run(name, func(t *testing.T) {
			a := &App{quit: make(chan struct{}), windowSeen: c.seen}
			if c.seen {
				a.windows = 1
			}
			first, opened := make(chan struct{}), make(chan int, 9)
			if c.ended {
				close(first)
			}
			go a.stopWithWindow(first, func() (<-chan struct{}, error) { opened <- 1; return make(chan struct{}), nil })
			time.Sleep(4200 * time.Millisecond)
			close(a.quit)
			if got := int32(len(opened)); got != c.want {
				t.Fatalf("opened %d more, wanted %d", got, c.want)
			}
		})
	}
}
