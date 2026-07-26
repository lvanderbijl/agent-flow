import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

const destination = resolve("dist/agents");
await rm(destination, { force: true, recursive: true });
await mkdir(destination, { recursive: true });
await cp("agents", destination, { recursive: true });
