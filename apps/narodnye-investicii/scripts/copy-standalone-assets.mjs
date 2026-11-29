// После `next build`: копирует public и .next/static в .next/standalone (нужно для `node server.js` в Docker/on-prem).
// На Vercel standalone не собирается — тогда скрипт ничего не делает и не ломает сборку.
import { cpSync, existsSync } from "node:fs";

if (!existsSync(".next/standalone")) {
  console.log("copy-standalone-assets: .next/standalone нет — пропускаю (Vercel или сборка без standalone).");
  process.exit(0);
}

cpSync("public", ".next/standalone/public", { recursive: true });
cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
console.log("copy-standalone-assets: public и .next/static скопированы в .next/standalone.");
