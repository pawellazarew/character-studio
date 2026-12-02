# Character Studio

A local 2D character animation editor for indie games. Build a character from parts and bones, pose it on a timeline, and export an animation for Godot or Unity. A sample courier is included.

## Run locally

Requires Node.js 20 or newer. No package installation is needed.

```sh
node server.mjs
```

Open [the editor on localhost](http://127.0.0.1:5188). Select the sample courier from the library to try the timeline. Use the export menu to create an atlas or an engine-specific export. The Unity importer is in `exporters/unity`.

Run `npm test` to check the animation engine, export formats, and local server.

[Project format](docs/FORMAT.md) · [Animation workflow](docs/WORKFLOW.md)
