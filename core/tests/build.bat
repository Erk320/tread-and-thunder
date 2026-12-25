@echo off
rem Builds and runs the engine-free tests on Windows. Output goes to core\tests\out (not in git).
setlocal
set "VS=C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
if not defined VCINSTALLDIR call "%VS%" >nul 2>nul
cd /d "%~dp0"
if not exist out mkdir out
for %%t in (world_test battle_test front_test event_test sim front_sim) do if exist %%t.cpp (
  cl /nologo /std:c++17 /O2 /EHsc /W3 /I..\src %%t.cpp /Fo:out\ /Fe:out\%%t.exe || exit /b 1
)
