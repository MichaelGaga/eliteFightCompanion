; Makes EliteFight-Setup.exe. Run by ../build.sh:  makensis -DVERSION=<x.y.z> -DEXE=<EliteFight.exe> -DOUT=<EliteFight-Setup.exe> elitefight.nsi
; EliteFight's own updates run it with /S /UPDATE: no questions, wait for EliteFight to close, replace it, open it again.
Unicode true
Target amd64-unicode   ; EliteFight.exe is 64-bit too
!include MUI2.nsh
!include FileFunc.nsh
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\EliteFight"

Name "Elite Fight"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\EliteFight"
InstallDirRegKey HKCU "${KEY}" InstallLocation
RequestExecutionLevel user   ; just for this person, so Windows does not ask for an administrator
SetCompressor /SOLID lzma
ManifestDPIAware true
BrandingText "Elite Fight ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "Elite Fight"
VIAddVersionKey FileDescription "Elite Fight setup"
VIAddVersionKey FileVersion "${VERSION}"
VIAddVersionKey LegalCopyright "Mike's Modding Workshop"

!define MUI_ICON elitefight.ico
!define MUI_UNICON elitefight.ico
!define MUI_WELCOMEFINISHPAGE_BITMAP side.bmp
!define MUI_WELCOMEPAGE_TITLE "Install Elite Fight"
!define MUI_WELCOMEPAGE_TEXT "This puts Elite Fight on your PC, with an icon on your desktop.$\r$\n$\r$\nPress Install to start."
!define MUI_FINISHPAGE_TITLE "Elite Fight is installed"
!define MUI_FINISHPAGE_TEXT "Set your camera up to the side of the bag, then press Start the round. When it asks about the camera, press Allow."
!define MUI_FINISHPAGE_RUN "$INSTDIR\EliteFight.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Elite Fight now"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "This removes Elite Fight from your PC. Your rounds and videos are kept, so they are there if you install it again."
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE English

Var Update   ; 1 when EliteFight itself started this setup

Function .onInit
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  IfErrors +2
  StrCpy $Update 1
FunctionEnd

; A program that is running cannot be replaced or removed, so ask for it to be closed first.
!macro WAIT_CLOSED un
Function ${un}WaitClosed
  StrCpy $1 0
  again:
  IfFileExists "$INSTDIR\EliteFight.exe" 0 done
  ClearErrors
  FileOpen $0 "$INSTDIR\EliteFight.exe" a
  IfErrors 0 free
  StrCmp $Update 1 0 ask
  IntOp $1 $1 + 1
  IntCmp $1 180 quit   ; about 90 seconds
  Sleep 500
  Goto again
  ask:
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Elite Fight is open. Close its window, then press Retry." /SD IDCANCEL IDRETRY again
  quit:
  SetErrorLevel 2
  Quit
  free:
  FileClose $0
  done:
FunctionEnd
!macroend
!insertmacro WAIT_CLOSED ""
!insertmacro WAIT_CLOSED "un."

Section
  Call WaitClosed
  SetOutPath "$INSTDIR"
  File "/oname=EliteFight.exe" "${EXE}"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  IfFileExists "$SMPROGRAMS\Elite Fight.lnk" 0 icons
  StrCmp $Update 1 done   ; an update leaves the icons as the person has them
  icons:
  CreateShortcut "$DESKTOP\Elite Fight.lnk" "$INSTDIR\EliteFight.exe"
  CreateShortcut "$SMPROGRAMS\Elite Fight.lnk" "$INSTDIR\EliteFight.exe"
  done:
  WriteRegStr HKCU "${KEY}" DisplayName "Elite Fight"
  WriteRegStr HKCU "${KEY}" DisplayVersion "${VERSION}"
  WriteRegStr HKCU "${KEY}" Publisher "Mike's Modding Workshop"
  WriteRegStr HKCU "${KEY}" DisplayIcon "$INSTDIR\EliteFight.exe"
  WriteRegStr HKCU "${KEY}" InstallLocation "$INSTDIR"
  WriteRegStr HKCU "${KEY}" UninstallString '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${KEY}" QuietUninstallString '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${KEY}" NoModify 1
  WriteRegDWORD HKCU "${KEY}" NoRepair 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${KEY}" EstimatedSize $0
  StrCmp $Update 1 0 +2
  Exec '"$INSTDIR\EliteFight.exe"'
SectionEnd

Section Uninstall
  Call un.WaitClosed
  Delete "$DESKTOP\Elite Fight.lnk"
  Delete "$SMPROGRAMS\Elite Fight.lnk"
  Delete "$INSTDIR\EliteFight.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
