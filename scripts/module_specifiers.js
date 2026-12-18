import ts from "typescript";

// The module specifiers of a JavaScript or declaration file: static imports and re-exports,
// side-effect imports, `import()` calls, import types and `require()` calls. Read with the
// TypeScript parser, so that a plain string cannot pass for an import and a comment or a
// space cannot hide one. `start` and `end` delimit the specifier text inside its quotes.
export function moduleSpecifiers(text, fileName) {
	const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, false);
	const found = [];
	const add = literal => {
		if (literal && ts.isStringLiteralLike(literal)) {
			found.push({ specifier: literal.text, start: literal.getStart(sourceFile) + 1, end: literal.end - 1 });
		}
	};
	const visit = node => {
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
			add(node.moduleSpecifier);
		} else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
			add(node.moduleReference.expression);
		} else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
			add(node.argument.literal);
		} else if (ts.isCallExpression(node) && isModuleCall(node.expression)) {
			add(node.arguments[0]);
		}
		ts.forEachChild(node, visit);
	};
	visit(sourceFile);
	return found;
}

function isModuleCall(callee) {
	return callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === "require");
}
