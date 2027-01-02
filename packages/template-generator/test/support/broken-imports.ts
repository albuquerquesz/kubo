import path from "node:path";

import ts from "typescript";

type Files = ReadonlyMap<string, string>;
type Module = { names: Set<string>; open: boolean };
type Import = { from: string; names: string[] };

const SOURCE = /\.(ts|tsx|mts|js|jsx|mjs)$/;
const COMPONENT = /\.(svelte|vue|astro)$/;
/** Written by other tools after the project is created. */
const WRITTEN_LATER = /(_generated|\/generated|\.gen|\+types|\/\$types|\.nuxt|\.source)(\/|\.|$)/;

function candidates(base: string): string[] {
  const extensions = ["ts", "tsx", "mts", "js", "jsx", "mjs"];
  return [
    base,
    ...extensions.map((extension) => `${base}.${extension}`),
    ...extensions.map((extension) => `${base}/index.${extension}`),
    // TypeScript sources may be imported with the extension they will have once compiled.
    base.replace(/\.js$/, ".ts"),
    base.replace(/\.js$/, ".tsx"),
  ];
}

function appOf(file: string): string {
  return file.split("/").slice(0, 2).join("/");
}

function readTarget(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value !== "object" || value === null) return undefined;
  for (const condition of Object.values(value)) {
    const target = readTarget(condition);
    if (target && SOURCE.test(target)) return target;
  }
  return undefined;
}

function readPackages(files: Files) {
  const packages = new Map<string, { root: string; exports: [string, string][] }>();
  for (const [file, content] of files) {
    if (path.basename(file) !== "package.json" || file === "package.json") continue;
    const manifest = JSON.parse(content);
    const entries = Object.entries(manifest.exports ?? {}).flatMap(
      ([key, value]): [string, string][] => {
        const target = readTarget(value);
        return target ? [[key, target]] : [];
      },
    );
    packages.set(manifest.name, { root: path.dirname(file), exports: entries });
  }
  return packages;
}

/** Checks that what each file imports from the project itself exists there. */
export function findBrokenImports(files: Files): string[] {
  const packages = readPackages(files);
  const modules = new Map<string, Module>();
  const problems: string[] = [];

  const find = (base: string) => candidates(path.normalize(base)).find((file) => files.has(file));

  /** The file, `null` when it should exist but does not, or undefined when it is not ours. */
  function resolve(from: string, specifier: string): string | null | undefined {
    const clean = specifier.replace(/\?.*$/, "");
    if (WRITTEN_LATER.test(clean)) return undefined;
    if (clean.startsWith(".")) return find(path.join(path.dirname(from), clean)) ?? null;
    if (clean.startsWith("@/")) {
      const rest = clean.slice(2);
      return find(`${appOf(from)}/src/${rest}`) ?? find(`${appOf(from)}/${rest}`) ?? null;
    }

    const name = clean.split("/").slice(0, 2).join("/");
    const workspace = packages.get(name);
    if (!workspace) return undefined;
    const subpath = `.${clean.slice(name.length)}`;
    for (const [key, target] of workspace.exports) {
      const [start = "", end] = key.split("*");
      if (end === undefined && key !== subpath) continue;
      if (end !== undefined && !(subpath.startsWith(start) && subpath.endsWith(end))) continue;
      const match =
        end === undefined ? "" : subpath.slice(start.length, subpath.length - end.length);
      const file = find(path.join(workspace.root, target.replaceAll("*", match)));
      if (file) return file;
    }
    return workspace.exports.length > 0 ? null : undefined;
  }

  function readModule(file: string): Module {
    const known = modules.get(file);
    if (known) return known;
    const module: Module = { names: new Set(), open: !SOURCE.test(file) };
    modules.set(file, module);
    if (module.open) return module;

    const source = parse(file, files.get(file) ?? "");
    for (const statement of source.statements) {
      if (ts.isExportAssignment(statement)) module.names.add("default");
      if (ts.isExportDeclaration(statement)) addExports(file, statement, module);
      if (!ts.canHaveModifiers(statement)) continue;
      const modifiers = ts.getModifiers(statement)?.map(({ kind }) => kind) ?? [];
      if (!modifiers.includes(ts.SyntaxKind.ExportKeyword)) continue;
      if (modifiers.includes(ts.SyntaxKind.DefaultKeyword)) module.names.add("default");
      if (ts.isVariableStatement(statement)) {
        for (const { name } of statement.declarationList.declarations) addBinding(name, module);
      } else if (isNamed(statement) && statement.name && ts.isIdentifier(statement.name)) {
        module.names.add(statement.name.text);
      }
    }
    return module;
  }

  function addExports(file: string, statement: ts.ExportDeclaration, module: Module) {
    const clause = statement.exportClause;
    if (clause && ts.isNamedExports(clause)) {
      clause.elements.forEach(({ name }) => module.names.add(name.text));
      return;
    }
    if (clause) {
      module.names.add(clause.name.text);
      return;
    }
    if (!statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier)) return;
    const target = resolve(file, statement.moduleSpecifier.text);
    if (!target) {
      module.open = true;
      return;
    }
    const inner = readModule(target);
    inner.names.forEach((name) => name !== "default" && module.names.add(name));
    module.open ||= inner.open;
  }

  for (const [file, content] of files) {
    if (WRITTEN_LATER.test(file) || (!SOURCE.test(file) && !COMPONENT.test(file))) continue;
    for (const { from, names } of readImports(file, content)) {
      const target = resolve(file, from);
      if (target === null) problems.push(`${file}: "${from}" does not exist`);
      if (!target) continue;
      const module = readModule(target);
      if (module.open) continue;
      for (const name of names) {
        if (!module.names.has(name)) problems.push(`${file}: "${from}" does not export "${name}"`);
      }
    }
  }
  return problems;
}

function parse(file: string, content: string) {
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(file, content, ts.ScriptTarget.Latest, false, kind);
}

function isNamed(
  statement: ts.Statement,
): statement is
  | ts.FunctionDeclaration
  | ts.ClassDeclaration
  | ts.InterfaceDeclaration
  | ts.TypeAliasDeclaration
  | ts.EnumDeclaration
  | ts.ModuleDeclaration {
  return (
    ts.isFunctionDeclaration(statement) ||
    ts.isClassDeclaration(statement) ||
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement) ||
    ts.isEnumDeclaration(statement) ||
    ts.isModuleDeclaration(statement)
  );
}

function addBinding(name: ts.BindingName, module: Module) {
  if (ts.isIdentifier(name)) {
    module.names.add(name.text);
    return;
  }
  for (const element of name.elements) {
    if (ts.isBindingElement(element)) addBinding(element.name, module);
  }
}

/** Svelte, Vue and Astro files keep their imports in a script block or between `---` lines. */
function readScripts(file: string, content: string): string[] {
  if (SOURCE.test(file)) return [content];
  const scripts = [...content.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(content);
  return [...(frontmatter ? [frontmatter] : []), ...scripts].map(([, script = ""]) => script);
}

function readImports(file: string, content: string): Import[] {
  return readScripts(file, content).flatMap((script) =>
    parse(SOURCE.test(file) ? file : `${file}.ts`, script).statements.flatMap(
      (statement): Import[] => {
        if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) return [];
        if (!statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier)) return [];
        return [{ from: statement.moduleSpecifier.text, names: listNames(statement) }];
      },
    ),
  );
}

function listNames(statement: ts.ImportDeclaration | ts.ExportDeclaration): string[] {
  const imported = ({ name, propertyName }: ts.ImportSpecifier | ts.ExportSpecifier) =>
    (propertyName ?? name).text;
  if (ts.isExportDeclaration(statement)) {
    const clause = statement.exportClause;
    return clause && ts.isNamedExports(clause) ? clause.elements.map(imported) : [];
  }
  const clause = statement.importClause;
  const bindings = clause?.namedBindings;
  return [
    ...(clause?.name ? ["default"] : []),
    ...(bindings && ts.isNamedImports(bindings) ? bindings.elements.map(imported) : []),
  ];
}
