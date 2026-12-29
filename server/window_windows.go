package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

// Opens the page in a plain window of its own (Edge comes with Windows; Chrome works too).
func openWindow(url, folder string) (<-chan struct{}, error) {
	var tries []string
	for _, env := range []string{"ProgramFiles(x86)", "ProgramFiles", "LocalAppData"} {
		if base := os.Getenv(env); base != "" {
			tries = append(tries, filepath.Join(base, `Microsoft\Edge\Application\msedge.exe`))
		}
	}
	for _, env := range []string{"ProgramFiles", "ProgramFiles(x86)", "LocalAppData"} {
		if base := os.Getenv(env); base != "" {
			tries = append(tries, filepath.Join(base, `Google\Chrome\Application\chrome.exe`))
		}
	}
	for _, exe := range tries {
		if _, err := os.Stat(exe); err != nil {
			continue
		}
		cmd := exec.Command(exe, "--app="+url, "--user-data-dir="+filepath.Join(folder, "window"), "--window-size=1240,860", "--autoplay-policy=no-user-gesture-required",
			"--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--disable-sync", "--disable-extensions",
			"--disable-features=msSleepingTabs,msEdgeSidebarV2,Translate",
			"--force_high_performance_gpu") // on a laptop with two graphics chips, Edge would pick the slow one
		if cmd.Start() != nil {
			continue
		}
		done := make(chan struct{})
		go func() { _ = cmd.Wait(); close(done) }()
		return done, nil
	}
	return nil, exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
}

// Windows itself refuses a second opener while the first copy runs, and lets go even if it crashes.
func lockFolder(folder string) (*os.File, error) {
	name, err := syscall.UTF16PtrFromString(filepath.Join(folder, "in-use"))
	if err != nil {
		return nil, err
	}
	h, err := syscall.CreateFile(name, syscall.GENERIC_WRITE, 0, nil, syscall.OPEN_ALWAYS, syscall.FILE_ATTRIBUTE_NORMAL, 0)
	if err != nil {
		return nil, err
	}
	return os.NewFile(uintptr(h), "in-use"), nil
}

// Runs a downloaded EliteFight-Setup.exe without any questions. /UPDATE makes it wait for Elite Fight to close and open it again.
func startSetup(path string) error { return exec.Command(path, "/S", "/UPDATE").Start() }

func tellUser(text string) {
	t, _ := syscall.UTF16PtrFromString(text)
	c, _ := syscall.UTF16PtrFromString("Elite Fight")
	_, _, _ = syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), 0x40)
}

func openFolder(path string) error { return exec.Command("explorer", path).Start() }
