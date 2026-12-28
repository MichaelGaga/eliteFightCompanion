package main

// Rounds are kept as plain files in one folder: a summary of each round, and next to it the tracked body points
// (dots, not video) so the judge can be taught better later.

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
)

var errGone = errors.New("That round is not here any more")
var goodID = regexp.MustCompile(`^[0-9]{12,14}$`) // the moment it started, in thousandths of a second

type Store struct {
	mu  sync.Mutex
	dir string
}

func openStore(folder string) (*Store, error) {
	s := &Store{dir: filepath.Join(folder, "rounds")}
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

func (s *Store) Remove(id string) error {
	path, err := s.path(id, ".json")
	if err != nil {
		return err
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
