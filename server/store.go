package main

// Rounds are kept as plain files: a summary of each round, and next to it the tracked body points, so the judge can be
// taught better later. Videos go in a folder of their own, under names a person can read, and never leave this PC.

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

var errGone = errors.New("That round is not here any more")
var goodID = regexp.MustCompile(`^[0-9]{12,14}$`) // the moment it started, in thousandths of a second
var goodVideo = regexp.MustCompile(`^\d{1,2}-[A-Z][a-z]{2}-\d{4} \d{1,2}\.\d{2}\.\d{2}(am|pm)( with tracker)?\.(mp4|webm)$`)

type Store struct {
	mu     sync.Mutex
	dir    string
	videos string
}

func openStore(folder, videos string) (*Store, error) {
	s := &Store{dir: filepath.Join(folder, "rounds"), videos: videos}
	return s, os.MkdirAll(s.dir, 0o755)
}

func (s *Store) path(id, end string) (string, error) {
	if !goodID.MatchString(id) {
		return "", errors.New("That is not a round")
	}
	return filepath.Join(s.dir, "round-"+id+end), nil
}

// Save writes next to the old file first, so a crash never leaves half a round.
func (s *Store) Save(id, end string, raw []byte) error {
	path, err := s.path(id, end)
	if err != nil {
		return err
	}
	if !json.Valid(raw) {
		return errors.New("That round did not come through properly")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := os.WriteFile(path+".new", raw, 0o644); err != nil {
		return err
	}
	return os.Rename(path+".new", path)
}

// SaveVideo keeps a recording of a round as it streams in, and answers with the name it was given.
// drawn: the version with the tracker drawn on. It sits right next to the plain one.
func (s *Store) SaveVideo(id, kind string, drawn bool, from io.Reader) (string, error) {
	ms, err := strconv.ParseInt(id, 10, 64)
	if err != nil || !goodID.MatchString(id) || kind != "mp4" && kind != "webm" {
		return "", errors.New("That is not a round")
	}
	if err := os.MkdirAll(s.videos, 0o755); err != nil {
		return "", err
	}
	name := time.UnixMilli(ms).Format("2-Jan-2006 3.04.05pm")
	if drawn {
		name += " with tracker"
	}
	name += "." + kind
	return name, s.keep(name, from)
}

// SaveOther keeps a video that is not from a round, with the tracker drawn on it, under the name it came with. It never writes over one.
func (s *Store) SaveOther(name string, from io.Reader) (string, error) {
	name = strings.Map(func(r rune) rune {
		if r < ' ' || strings.ContainsRune(`<>:"/\|?*`, r) {
			return ' '
		}
		return r
	}, strings.TrimSuffix(name, filepath.Ext(name)))
	if r := []rune(name); len(r) > 100 {
		name = string(r[:100])
	}
	if name = strings.Trim(name, " ."); name == "" {
		name = "Video"
	}
	if err := os.MkdirAll(s.videos, 0o755); err != nil {
		return "", err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for n := 1; ; n++ {
		full := name + " with tracker.mp4"
		if n > 1 {
			full = fmt.Sprintf("%s with tracker (%d).mp4", name, n)
		}
		if _, err := os.Stat(filepath.Join(s.videos, full)); os.IsNotExist(err) {
			return full, s.keep(full, from)
		} else if n > 999 {
			return "", errors.New("There are too many videos with that name")
		}
	}
}

// keep writes a video next to its final place first, so a half finished one never shows up.
func (s *Store) keep(name string, from io.Reader) error {
	path := filepath.Join(s.videos, name)
	f, err := os.Create(path + ".new")
	if err != nil {
		return err
	}
	_, err = io.Copy(f, from)
	if e := f.Close(); err == nil {
		err = e
	}
	if err == nil {
		err = os.Rename(path+".new", path)
	}
	if err != nil {
		_ = os.Remove(path + ".new")
	}
	return err
}

// Video finds a recording that a round's summary names, the plain one or the drawn one. Only a bare name in the videos folder will do.
func (s *Store) Video(id string, drawn bool) (string, error) {
	path, err := s.path(id, ".json")
	if err != nil {
		return "", err
	}
	raw, err := os.ReadFile(path)
	var in struct{ Video, Drawn string }
	if err != nil || json.Unmarshal(raw, &in) != nil {
		return "", errGone
	}
	name := in.Video
	if drawn {
		name = in.Drawn
	}
	if !goodVideo.MatchString(name) {
		return "", errGone
	}
	path = filepath.Join(s.videos, name)
	if _, err := os.Stat(path); err != nil {
		return "", errGone
	}
	return path, nil
}

// VideoSize adds up the space the videos in the folder take.
func (s *Store) VideoSize() (total int64) {
	list, _ := os.ReadDir(s.videos)
	for _, f := range list {
		if i, err := f.Info(); err == nil && (strings.HasSuffix(f.Name(), ".mp4") || strings.HasSuffix(f.Name(), ".webm")) {
			total += i.Size()
		}
	}
	return total
}

// Remove deletes a round with its body points and its recordings.
func (s *Store) Remove(id string) error {
	path, err := s.path(id, ".json")
	if err != nil {
		return err
	}
	for _, drawn := range []bool{true, false} {
		if video, err := s.Video(id, drawn); err == nil {
			// A just-closed replay may still be finishing its last range request.
			err = os.Remove(video)
			for i := 0; err != nil && i < 8; i++ {
				time.Sleep(75 * time.Millisecond)
				err = os.Remove(video)
			}
			if err != nil {
				return errors.New("The video is open in another app. Close it, then try again")
			}
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := os.Remove(path); err != nil {
		return errGone
	}
	_ = os.Remove(strings.TrimSuffix(path, ".json") + "-points.json")
	return nil
}

// Rounds gives every summary, newest first. A file that cannot be read is skipped, never deleted.
func (s *Store) Rounds() []json.RawMessage {
	s.mu.Lock()
	defer s.mu.Unlock()
	list, _ := filepath.Glob(filepath.Join(s.dir, "round-*.json"))
	sort.Sort(sort.Reverse(sort.StringSlice(list)))
	out := []json.RawMessage{}
	for _, path := range list {
		if strings.HasSuffix(path, "-points.json") {
			continue
		}
		if raw, err := os.ReadFile(path); err == nil && json.Valid(raw) {
			out = append(out, raw)
		}
	}
	return out
}
