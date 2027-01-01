package main

// The small web server behind the window. It answers this PC only.

import (
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

//go:embed all:dist
var distFiles embed.FS

func init() { // a PC can have these set wrongly, and then the window stays empty
	for end, kind := range map[string]string{".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".mp4": "video/mp4", ".webm": "video/webm", ".json": "application/json", ".woff2": "font/woff2"} {
		_ = mime.AddExtensionType(end, kind)
	}
}

type App struct {
	store  *Store
	quit   chan struct{}
	once   sync.Once
	update updater

	mu         sync.Mutex
	windows    int       // windows open now
	windowSeen bool      // one has been open
	windowGone time.Time // when the last one closed
}

func newApp(s *Store) *App { return &App{store: s, quit: make(chan struct{})} }
func (a *App) stop()       { a.once.Do(func() { close(a.quit) }) }

// Only this PC, and only under its own plain name, so a web page elsewhere cannot reach in under a made-up name.
func fromHere(r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	ip := net.ParseIP(host)
	if err != nil || ip == nil || !ip.IsLoopback() {
		return false
	}
	h, _, err := net.SplitHostPort(r.Host)
	if err != nil {
		h = r.Host
	}
	return h == "127.0.0.1" || h == "localhost"
}

func send(w http.ResponseWriter, v any) {
	raw, err := json.Marshal(v)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(raw)
}
func fail(w http.ResponseWriter, err error) {
	code := 400
	if errors.Is(err, errGone) {
		code = 404
	}
	var pathErr *os.PathError
	if errors.As(err, &pathErr) {
		code = 500
	}
	http.Error(w, err.Error(), code)
}

type Info struct {
	Version   string `json:"version"`
	Videos    string `json:"videos"`
	VideoSize int64  `json:"videoSize"`
	Update    Update `json:"update"`
}

func (a *App) info() Info {
	return Info{version, a.store.videos, a.store.VideoSize(), a.update.state()}
}

func (a *App) routes() http.Handler {
	mux := http.NewServeMux()
	dist, _ := fs.Sub(distFiles, "dist")
	files := http.FileServer(http.FS(dist))
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/assets/") { // their names change whenever they do
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
		files.ServeHTTP(w, r)
	})

	mux.HandleFunc("GET /api/rounds", func(w http.ResponseWriter, r *http.Request) { send(w, a.store.Rounds()) })
	save := func(end string, most int64) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, most))
			if err == nil {
				err = a.store.Save(r.PathValue("id"), end, raw)
			}
			if err != nil {
				fail(w, err)
				return
			}
			send(w, map[string]bool{"ok": true})
		}
	}
	mux.HandleFunc("POST /api/rounds/{id}", save(".json", 1<<20))
	mux.HandleFunc("POST /api/rounds/{id}/points", save("-points.json", 64<<20))
	mux.HandleFunc("GET /api/rounds/{id}/points", func(w http.ResponseWriter, r *http.Request) {
		path, err := a.store.path(r.PathValue("id"), "-points.json")
		if err != nil {
			fail(w, err)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		http.ServeFile(w, r, path)
	})
	mux.HandleFunc("POST /api/rounds/{id}/video/{kind}", func(w http.ResponseWriter, r *http.Request) {
		name, err := a.store.SaveVideo(r.PathValue("id"), r.PathValue("kind"), r.URL.Query().Has("drawn"), http.MaxBytesReader(w, r.Body, 4<<30))
		if err != nil {
			fail(w, err)
			return
		}
		send(w, map[string]string{"video": name})
	})
	mux.HandleFunc("POST /api/videos", func(w http.ResponseWriter, r *http.Request) {
		name, err := a.store.SaveOther(r.URL.Query().Get("name"), http.MaxBytesReader(w, r.Body, 8<<30))
		if err != nil {
			fail(w, err)
			return
		}
		send(w, map[string]string{"video": name})
	})
	mux.HandleFunc("GET /api/rounds/{id}/video", func(w http.ResponseWriter, r *http.Request) {
		path, err := a.store.Video(r.PathValue("id"), false)
		if err != nil {
			fail(w, err)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		http.ServeFile(w, r, path)
	})
	mux.HandleFunc("DELETE /api/rounds/{id}", func(w http.ResponseWriter, r *http.Request) {
		if err := a.store.Remove(r.PathValue("id")); err != nil {
			fail(w, err)
			return
		}
		send(w, a.store.Rounds())
	})
	mux.HandleFunc("POST /api/folder", func(w http.ResponseWriter, r *http.Request) {
		_ = os.MkdirAll(a.store.videos, 0o755)
		if err := openFolder(a.store.videos); err != nil {
			fail(w, err)
			return
		}
		send(w, a.info())
	})

	mux.HandleFunc("GET /api/host/info", func(w http.ResponseWriter, r *http.Request) { send(w, a.info()) })
	mux.HandleFunc("POST /api/host/quit", func(w http.ResponseWriter, r *http.Request) {
		send(w, map[string]bool{"ok": true})
		go func() { time.Sleep(300 * time.Millisecond); a.stop() }()
	})
	mux.HandleFunc("POST /api/host/update", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ Do string }
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<10)).Decode(&in) != nil {
			http.Error(w, "That did not come through properly", 400)
			return
		}
		switch in.Do {
		case "check":
			a.update.check(false)
		case "install":
			if err := a.update.install(a.stop); err != nil {
				fail(w, err)
				return
			}
		case "later":
			a.update.later()
		}
		send(w, a.info())
	})
	// Another copy asks this first, so starting it twice just shows the window again.
	mux.HandleFunc("GET /api/host/hello", func(w http.ResponseWriter, r *http.Request) {
		send(w, map[string]string{"app": "elitefight", "version": version})
	})
	// Stays open as long as the window does. This is how the program knows to stop when you close it.
	mux.HandleFunc("GET /api/host/window", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-store")
		a.mu.Lock()
		a.windows++
		a.windowSeen = true
		a.mu.Unlock()
		defer func() {
			a.mu.Lock()
			a.windows--
			a.windowGone = time.Now()
			a.mu.Unlock()
		}()
		tick := time.NewTicker(10 * time.Second)
		defer tick.Stop()
		for {
			if _, err := fmt.Fprint(w, "data: on\n\n"); err != nil {
				return
			}
			_ = http.NewResponseController(w).Flush()
			select {
			case <-r.Context().Done():
				return
			case <-a.quit:
				return
			case <-tick.C:
			}
		}
	})

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "no-referrer")
		// The window may only talk to this program. This is what keeps everything on this PC:
		// the body tracker tries to send usage counts to Google, and this stops it.
		h.Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; connect-src 'self'; worker-src 'self' blob:; form-action 'none'; base-uri 'none'")
		if !fromHere(r) {
			http.Error(w, "Only on the PC that runs Elite Fight", 403)
			return
		}
		if r.Method != "GET" && r.Method != "HEAD" && r.Header.Get("X-EliteFight") == "" {
			http.Error(w, "Not from Elite Fight", 403)
			return
		}
		mux.ServeHTTP(w, r)
	})
}
