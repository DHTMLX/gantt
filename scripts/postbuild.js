// Generates codebase/dhtmlxgantt.d.ts and codebase/dhtmlxgantt.es.d.ts after a build, from
// src/types/gantt_types.ts with the scale types inlined: the package ships only codebase/.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { inlineSourceTypeImports } from "./type_declarations.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
const template = fs.readFileSync(path.join(rootDir, "src", "types", "gantt_types.ts"), "utf8");
const scaleTypesPath = path.join(rootDir, "src", "core", "common", "scale_types.ts");
const content = inlineSourceTypeImports(template, scaleTypesPath).replace(/{{version}}/g, pkg.version);

fs.writeFileSync(path.join(rootDir, "codebase", "dhtmlxgantt.d.ts"), content);
fs.writeFileSync(path.join(rootDir, "codebase", "dhtmlxgantt.es.d.ts"), content);
console.log("codebase/dhtmlxgantt.d.ts generated");
