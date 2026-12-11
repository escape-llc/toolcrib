# Windows dev machine

Index: [AGENTS.md](../AGENTS.md). Read this before running shell commands or writing files on the Windows dev machine.

## Dev machine is Windows — use PowerShell, not Bash

The primary dev machine is Windows, and its `Bash` tool is a minimal git-bash without coreutils (`ls`, `grep`, `rm`, `find`, `head`, `tail`, `sleep`, even `node`/`npm` are missing or unreliable). Run shell commands (`npm`, `node`, `git`, ...) via PowerShell. Use the Read/Write/Edit/Glob/Grep tools for file operations instead of either shell.

- `Start-Process` needs the real executable name (`npm.cmd`, `npx.cmd`), never `npm`. Reason: a bare name fails silently (no process, no error) because PATHEXT resolution is a shell feature.
- The console mangles non-ASCII characters on read-back even when the file is correct UTF-8. Verify bytes with `[System.IO.File]::ReadAllText(path, [System.Text.Encoding]::UTF8)` before assuming corruption.
- Write files with the Write/Edit tools, or `[IO.File]::WriteAllText(path, text, (New-Object System.Text.UTF8Encoding $false))`. Never `Set-Content -Encoding utf8` or `Out-File` in Windows PowerShell 5.1: they prepend a BOM, which `git commit -F` keeps.
- Never rely on a previous call's `cd`; give every command its own path.
- `.gitattributes` (`* text=auto eol=lf`) normalizes line endings only in the index. A file checked out as CRLF stays CRLF on disk, and `git status` and `git checkout HEAD -- <file>` both no-op on it (autocrlf-aware comparison treats them as equal). Check with a byte-level test (`buffer.includes(0x0d)` in Node). To fix: delete the file, then `git checkout HEAD -- <file>`. A CRLF shebang (`#!/usr/bin/env node\r`) breaks execution on Linux/Mac (`cli/src/index.js`). Confirm the real cause before "fixing" a CRLF-looking error.
- Python on Windows rewrites a file in the wrong form: text mode translates `\n` to `\r\n` unless `open()` gets `newline=''` (#411, `ScrollArea.tsx`), and reads/writes cp1252 unless it gets `encoding='utf-8'`. `git diff --stat` normalizes newlines and hides the damage. Prefer Edit/Write for any change. Use a `python3`/shell one-liner only for read-only inspection, or pass `newline=''` and `encoding='utf-8'` and then verify bytes (no `0x0d`, strict UTF-8 decode). Content with escape sequences (`\n`, `\r`) must not go through a shell heredoc (git-bash turns them into real line breaks and carriage returns); write a script file with the Write tool and run that.