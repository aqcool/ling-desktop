import { fileURLToPath } from "node:url";
import { main } from "@earendil-works/pi-coding-agent";

if (process.env.INIT_CWD) process.chdir(process.env.INIT_CWD);
const extension = fileURLToPath(new URL("./index.ts", import.meta.url));
await main(["--extension", extension, ...process.argv.slice(2)]);
