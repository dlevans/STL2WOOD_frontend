# STL2WOOD frontend

The page for STL2WOOD (React + Vite + three.js): upload a model, size it, pick plywood, and get
the frame parts, sheets, downloads and a 3D viewer. It needs the server from
[STL2WOOD_backend](https://github.com/dlevans/STL2WOOD_backend).

**Just want to use the app?** On Windows, download
[STL2WOOD.exe](https://github.com/dlevans/STL2WOOD_backend/releases/latest/download/STL2WOOD.exe)
and double-click it. On macOS or Linux, follow
[Run from source](https://github.com/dlevans/STL2WOOD_backend#run-from-source-windows-macos-linux)
in the backend README.

**How to use it:** see the [user guide](docs/USER-GUIDE.md).

## Working on the page (Windows, macOS, Linux)

You need [Python 3.12](https://www.python.org/downloads/), [Node.js 20+](https://nodejs.org/) and
[Git](https://git-scm.com/). Clone both repos side by side and use two terminals.

Terminal 1, the server (macOS / Linux):

    git clone https://github.com/dlevans/STL2WOOD_backend
    cd STL2WOOD_backend
    python3 -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
    uvicorn app:app --reload --port 8000

On Windows (PowerShell), make and activate the venv with `python -m venv .venv` and
`.venv\Scripts\Activate.ps1` instead; the other commands are the same.

Terminal 2, the page (all systems):

    git clone https://github.com/dlevans/STL2WOOD_frontend
    cd STL2WOOD_frontend
    npm ci
    npm run dev

Open http://localhost:5290. The page reloads when you edit a file in `src/`, and requests to
`/api` are forwarded to the server on port 8000.
