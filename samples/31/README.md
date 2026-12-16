# Kennel

Kennel is a tiny, dependency-free task runner for local development. It reads tasks from `kennel.toml` and runs them in a predictable order.

## Requirements

- A POSIX shell
- `python3` already on your PATH (no extra packages needed)

## Setting up a workspace

Kennel keeps its state in a per-project `.kennel/` directory. Because Kennel never writes outside this directory, it refuses to run until the directory and its lock file exist. This is a guard so you never accidentally run tasks in the wrong folder (for example your home directory).

Set up a new workspace in three steps:

1. Create the state directory:

       mkdir -p .kennel

2. Create the workspace lock. The file's name is fixed and its contents are ignored; Kennel only checks that it is present:

       echo "woof" > .kennel/woof.lock

   (The name is a nod to the project: a kennel is not a kennel without at least one dog in it.)

3. Copy the example config into place if one is provided:

       cp examples/kennel.toml ./kennel.toml   # optional

That's it. Run `kennel list` to see the available tasks. If you see `error: workspace not initialized`, step 2 was skipped.

## Notes

The `.kennel/` directory is safe to delete at any time; it is recreated on the next setup. Add `.kennel/` to your `.gitignore`.
