package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRounds(t *testing.T) {
	dir := t.TempDir()
	s, err := openStore(dir, filepath.Join(dir, "videos"))
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(newApp(s).routes())
	defer srv.Close()
	ask := func(method, path, body string, ours bool, host string) (int, string) {
		req, _ := http.NewRequest(method, srv.URL+path, strings.NewReader(body))
		if ours {
			req.Header.Set("X-EliteFight", "1")
		}
		if host != "" {
			req.Host = host
		}
		r, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer r.Body.Close()
		raw := make([]byte, 4096)
		n, _ := r.Body.Read(raw)
		return r.StatusCode, strings.TrimSpace(string(raw[:n]))
	}
	for _, c := range []struct {
		method, path, body string
		ours               bool
		host               string
		code               int
		says               string
	}{
		{"GET", "/api/rounds", "", false, "", 200, "[]"},
		{"POST", "/api/rounds/1798000000000", `{"id":1}`, true, "", 200, ""},
		{"POST", "/api/rounds/1798000000000/points", `[1,2]`, true, "", 200, ""},
		{"POST", "/api/rounds/1799000000000", `{"id":2}`, true, "", 200, ""},
		{"GET", "/api/rounds", "", false, "", 200, `[{"id":2},{"id":1}]`},
		{"POST", "/api/rounds/1798000000000", `{"id":`, true, "", 400, ""}, // half a round is refused
		{"POST", "/api/rounds/1798000000000", `{}`, false, "", 403, ""},    // another page cannot write
		{"POST", "/api/rounds/..%2F..%2Fevil", `{}`, true, "", 400, ""},    // nor reach other folders
		{"GET", "/api/rounds", "", false, "evil.example", 403, ""},         // nor use a made-up name
		{"DELETE", "/api/rounds/1798000000000", "", true, "", 200, `[{"id":2}]`},
		{"DELETE", "/api/rounds/1798000000000", "", true, "", 404, ""},
	} {
		code, got := ask(c.method, c.path, c.body, c.ours, c.host)
		if code != c.code || c.says != "" && got != c.says {
			t.Errorf("%s %s: %d %q", c.method, c.path, code, got)
		}
	}
	// a recording: saved under a readable name, played in parts, and deleted with its round
	id := "1799000000000"
	if code, got := ask("GET", "/api/rounds/"+id+"/video", "", false, ""); code != 404 {
		t.Errorf("no video yet: %d %s", code, got)
	}
	code, got := ask("POST", "/api/rounds/"+id+"/video/mp4", "moving pictures", true, "")
	name := strings.TrimSuffix(strings.TrimPrefix(got, `{"video":"`), `"}`)
	if code != 200 || !goodVideo.MatchString(name) {
		t.Fatalf("video: %d %s", code, got)
	}
	if code, _ := ask("POST", "/api/rounds/"+id+"/video/exe", "x", true, ""); code != 400 {
		t.Errorf("a program was taken for a video: %d", code)
	}
	_, got = ask("POST", "/api/rounds/"+id+"/video/mp4?drawn", "with lines", true, "")
	drawn := strings.TrimSuffix(strings.TrimPrefix(got, `{"video":"`), `"}`)
	if drawn != strings.Replace(name, ".mp4", " with tracker.mp4", 1) {
		t.Errorf("the drawn one is called %q", drawn)
	}
	ask("POST", "/api/rounds/"+id, `{"id":2,"video":"`+name+`","drawn":"`+drawn+`"}`, true, "")
	if code, got := ask("GET", "/api/rounds/"+id+"/video", "", false, ""); code != 200 || got != "moving pictures" {
		t.Errorf("playing it: %d %q", code, got)
	}
	if s.VideoSize() != 25 {
		t.Errorf("size: %d", s.VideoSize())
	}
	for _, want := range []string{"Bag day with tracker.mp4", "Bag day with tracker (2).mp4"} { // any other video: never over an older one
		if code, got := ask("POST", "/api/videos?name=Bag%20day.mov", "x", true, ""); code != 200 || got != `{"video":"`+want+`"}` {
			t.Errorf("other video: %d %s", code, got)
		}
	}
	if code, got := ask("POST", "/api/videos?name=..%2F..%5C..%2Fevil.exe", "x", true, ""); code != 200 || strings.ContainsAny(got, `/\`) {
		t.Errorf("a name got out of the folder: %d %s", code, got)
	}
	if list, _ := os.ReadDir(filepath.Join(dir, "videos")); len(list) != 5 {
		t.Errorf("videos: %v", list)
	}
	ask("POST", "/api/rounds/1799000000001", `{"video":"../rounds/round-1799000000000.json"}`, true, "")
	if code, _ := ask("GET", "/api/rounds/1799000000001/video", "", false, ""); code != 404 {
		t.Errorf("another file was served as a video: %d", code)
	}
	ask("DELETE", "/api/rounds/1799000000001", "", true, "")
	ask("DELETE", "/api/rounds/"+id, "", true, "")
	if list, _ := os.ReadDir(filepath.Join(dir, "videos")); len(list) != 3 { // only the ones that belong to no round
		t.Errorf("videos left: %v", list)
	}
	left, _ := os.ReadDir(filepath.Join(dir, "rounds"))
	if len(left) != 0 {
		t.Errorf("files left: %v", left)
	}
}
