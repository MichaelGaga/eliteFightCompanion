// Elite Fight Companion: one program that shows the app in its own window and keeps your rounds on this PC.
// It answers this PC only. Recordings are kept in this PC's own Videos folder and are never sent anywhere.
package main

import (
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const firstPort = 5800

// Take the usual port, or the next free one.
func listen(first int) (net.Listener, int, error) {
	var err error
	for p := first; p < first+20; p++ {
		var l net.Listener
		if l, err = net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", p)); err == nil {
			return l, p, nil
		}
	}
	return nil, 0, err
}

// Finds an Elite Fight that is already open, whichever of its ports it took. 0 means none.
func alreadyRunning(first int) int {
	found := make(chan int, 20)
	for p := first; p < first+20; p++ {
		go func() {
			if answers(p) {
				found <- p
			} else {
				found <- 0
			}
		}()
	}
	for range 20 {
		if p := <-found; p != 0 {
			return p
		}
	}
	return 0
}

func answers(port int) bool {
	c := http.Client{Timeout: 900 * time.Millisecond}
	r, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/api/host/hello", port))
	if err != nil {
		return false
	}
	defer r.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(r.Body, 200))
	return r.StatusCode == 200 && strings.Contains(string(raw), `"elitefight"`)
}

func dataFolder() string {
	base, err := os.UserConfigDir() // on Windows: AppData\Roaming
	if err != nil {
		base = "."
	}
	return filepath.Join(base, "EliteFight")
}

// Where a person would look for videos.
func videosFolder() string {
	home, err := os.UserHomeDir()
	if err != nil {
		return filepath.Join(dataFolder(), "videos")
	}
	return filepath.Join(home, "Videos", "Elite Fight")
}

func main() {
	folder := flag.String("data", dataFolder(), "folder that holds the rounds")
	videos := flag.String("videos", videosFolder(), "folder for the recordings")
	port := flag.Int("port", firstPort, "first port to try")
	noWindow := flag.Bool("no-window", false, "serve only, without the window")
	flag.Parse()

	_ = os.MkdirAll(*folder, 0o755)
	lock, err := lockFolder(*folder) // two copies must never write the same rounds
	if err != nil {
		for range 6 {
			if p := alreadyRunning(*port); p != 0 {
				if !*noWindow {
					_, _ = openWindow(fmt.Sprintf("http://127.0.0.1:%d/", p), *folder)
				}
				return
			}
			time.Sleep(700 * time.Millisecond)
		}
		tellUser("Elite Fight is already open, but it is not answering.\nClose it in Task Manager, then start it again.")
		os.Exit(1)
	}
	defer lock.Close()
	store, err := openStore(*folder, *videos)
	if err != nil {
		tellUser("Elite Fight could not open its data folder:\n" + err.Error())
		os.Exit(1)
	}
	l, used, err := listen(*port)
	if err != nil {
		tellUser("Elite Fight could not start:\n" + err.Error())
		os.Exit(1)
	}
	app := newApp(store)
	srv := &http.Server{Handler: app.routes(), ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 60 * time.Second, ErrorLog: log.New(io.Discard, "", 0)}
	go func() {
		if err := srv.Serve(l); err != http.ErrServerClosed {
			app.stop()
		}
	}()
	fmt.Println("Elite Fight", version, "is on:", fmt.Sprintf("http://127.0.0.1:%d/", used))
	if !*noWindow {
		open := func() (<-chan struct{}, error) {
			return openWindow(fmt.Sprintf("http://127.0.0.1:%d/", used), *folder)
		}
		closed, err := open()
		if err != nil {
			tellUser("Elite Fight is on, but no browser could be opened. On this PC, go to:\n" + fmt.Sprintf("http://127.0.0.1:%d/", used))
		}
		go app.stopWithWindow(closed, open)
		go func() { // look for a newer version now, and twice a day while the window stays open
			for wait := 3 * time.Second; ; wait = 12 * time.Hour {
				time.Sleep(wait)
				app.update.check(true)
			}
		}()
	}
	tidyUpdates()
	<-app.quit
	time.Sleep(200 * time.Millisecond)
	_ = srv.Close()
	store.mu.Lock() // let a save in progress finish
	if setup := app.update.waiting(); setup != "" {
		if err := startSetup(setup); err != nil { // it waits for this copy to end, puts the new one in place and opens it
			tellUser("The update could not start, so nothing has changed.\nOpen Elite Fight again to carry on.")
		}
	}
}

// How long the window gets to show up: after its browser has already ended, and when the browser is still there but shows nothing.
var lateEnded, lateOpen = 3 * time.Second, 15 * time.Second

// Closing the window stops Elite Fight, so nothing keeps running unseen.
// closed is told when a window of our own ends; it is nil when the page opened as a tab in a normal browser.
// Right after an update the last window can still be closing, and it swallows the new one. So a window that never shows up is opened once more.
func (a *App) stopWithWindow(closed <-chan struct{}, open func() (<-chan struct{}, error)) {
	wait := 20 * time.Second
	if closed != nil {
		wait = 5 * time.Minute // our own window tells us itself; this is only a safety net
	}
	tick := time.NewTicker(time.Second)
	defer tick.Stop()
	var ended time.Time
	started, again := time.Now(), closed != nil
	for {
		select {
		case <-a.quit:
			return
		case <-closed:
			closed, ended = nil, time.Now()
			wait = 4 * time.Second // time for the page itself to report that it is gone
		case <-tick.C:
			a.mu.Lock()
			gone := a.windowSeen && a.windows == 0 && time.Since(a.windowGone) > wait
			never := !a.windowSeen && !ended.IsZero() && time.Since(ended) > 20*time.Second
			late := again && !a.windowSeen && (!ended.IsZero() && time.Since(ended) > lateEnded || time.Since(started) > lateOpen)
			a.mu.Unlock()
			if late {
				again = false
				if c, err := open(); err == nil && c != nil {
					closed, ended, wait = c, time.Time{}, 5*time.Minute
				}
				continue
			}
			if gone || never {
				a.stop()
				return
			}
		}
	}
}
