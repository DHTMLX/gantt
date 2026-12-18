import fs from "fs";
import { moduleSpecifiers } from "./module_specifiers.js";

// Used by the core builds of this repository and, staged next to module_specifiers.js, by the
// postbuild script of the generated MIT repository (_dev/scripts/mit_repo/manifest.js), so the
// module takes every path from its caller.

// The import, with the line comments right above it: they describe the source layout.
const SCALE_TYPES_IMPORT = /^(?:\/\/[^\n]*\n)*import type \{[^}]*\} from "\.\.\/core\/common\/scale_types";\r?\n(?:export type \{[^}]*\};\r?\n)?/m;
const LEADING_LINE_COMMENTS = /^(?:\/\/[^\n]*\n)+\s*/;

function hasRelativeImport(text, fileName) {
	return moduleSpecifiers(text, fileName).some(({ specifier }) => /^\.{1,2}\//.test(specifier));
}

// types/gantt_types.ts imports the scale types from a source module (core/common/scale_types.ts,
// at `scaleTypesPath`) that a core package does not ship (it has only codebase/), so the
// declaration file carries that module inline. Fails on any other relative import, which a
// package could not resolve.
export function inlineSourceTypeImports(text, scaleTypesPath) {
	if (!scaleTypesPath) {
		throw new Error("inlineSourceTypeImports needs the path of scale_types.ts.");
	}
	if (!SCALE_TYPES_IMPORT.test(text)) {
		throw new Error("Expected gantt_types.ts to import its scale types from ../core/common/scale_types.");
	}
	const scaleTypes = fs.readFileSync(scaleTypesPath, "utf-8");
	if (hasRelativeImport(scaleTypes, scaleTypesPath)) {
		throw new Error(`${scaleTypesPath} must stay a leaf module: it is inlined into the declaration file.`);
	}
	// The leading line comments address contributors ("import it from here"); a package has no
	// such module, so they stay out. The JSDoc of each type is public and stays in.
	const publicTypes = scaleTypes.replace(LEADING_LINE_COMMENTS, "").trimEnd();
	const inlined = text.replace(SCALE_TYPES_IMPORT, () => `${publicTypes}\n`);
	if (hasRelativeImport(inlined, "dhtmlxgantt.d.ts")) {
		throw new Error("The core declaration file has a relative import that a core package cannot resolve.");
	}
	return inlined;
}
