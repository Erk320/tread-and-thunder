@echo off
rem Builds the engine-free tests on Windows. Output goes to core\tests\out (not in git).
rem   build.bat            all of them, several at the same time
rem   build.bat surv_test  only this one
setlocal enabledelayedexpansion
set "VS=C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
if not defined VCINSTALLDIR call "%VS%" >nul 2>nul
cd /d "%~dp0"
if not exist out mkdir out
set "LIST=%*"
if "%LIST%"=="" set "LIST=world_test battle_test arena_test front_test event_test surv_test mission_test sim map_sim front_sim run_sim"
set "FILES="
for %%t in (%LIST%) do if exist %%t.cpp set "FILES=!FILES! %%t.cpp"
cl /nologo /std:c++17 /O2 /EHsc /W3 /MP6 /c /I..\src !FILES! /Fo:out\ || exit /b 1
for %%t in (%LIST%) do if exist %%t.cpp ( link /nologo out\%%t.obj /OUT:out\%%t.exe || exit /b 1 )
