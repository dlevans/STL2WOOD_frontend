# STL2WOOD frontend

React + Vite + three.js page for STL2WOOD: upload a model, size it, pick plywood, and get the
frame parts, sheets, downloads and a 3D viewer. Backend: https://github.com/dlevans/STL2WOOD_backend

## Run locally

    npm install
    npm run dev        # http://localhost:5290, forwards /api to the backend on :8000

## Deploy on Render

New > Blueprint > this repo (uses `render.yaml`), or New > Static Site with
build `npm ci && npm run build` and publish directory `dist`.

Set `VITE_API_URL` to the backend's URL (no trailing slash). It is read at build time, so
redeploy after changing it.
