import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { parseSync, type Plugin } from 'vite'
import { bloomNameEdits, type NameEdit } from '../../src/shared/bloom/bloom-name'

// Puts Bloom's name in the texts that stand in the code, while building. The source stays as Orca wrote it.

/** Files whose texts are not words for a person or an agent, or are Orca's own documents. */
const NOT_THESE = [
  // The names of this app are made there.
  /\/shared\/bloom\//,
  // Sentences by which this app, old chats and Orca's app for the phone recognise a message; the window translates them.
  /\/(?:agent-session-restart-continuation|bot-created-kickoff|orca-dispatch-status-prompt|dispatch-brief-pointer|windows-brief-pointer-sandbox-hint|agent-session-continuation-source-title)\.ts$/,
  /\/shared\/host-copy\//,
  // Skills are Orca's documents; they are compared with the ones on GitHub.
  /\/(?:skills\/guides\/|bundled-skill-(?:guides|sources))/,
  // Descriptions for makers of plugins, which Orca publishes.
  /\/plugins\/(?:authoring|manifest|declarative|kit|types)\//,
  // Programs written out as text for shells, agents and other computers, which recognise their own older versions.
  /\/(?:shell-startup|shell-readiness|local-pty|managed-extensions|installation\/scripts|telemetry)\//,
  /\/main\/cli\/(?:wsl|launchers|appimage)\//,
  /\/(?:agent-view-mod-source|agent-status-plugin-source|hermes-managed-plugin-source|setup-runner-script-text)\.ts$/,
  /\/(?:pi|amp|opencode2?|hermes)\/.*(?:extension|plugin)/,
  /\.test\.|fixture/
]

type Node = { type: string; start: number; end: number; [key: string]: unknown }

/** Calls that look for a text, or make a path or a folder of it. */
const LOOKS_FOR =
  /(?:^|\.)(?:includes|startsWith|endsWith|indexOf|lastIndexOf|split|has|get|join|joinPath|resolve|reserveWorkspaceFolder|matchAll|match|test|search|querySelector\w*|getItem|setItem)$/
/** Code or a script inside a text, and marks by which Orca finds its own lines again. */
const CODE_OR_MARK =
  /^\s*(?:#(?!\d)|\/\/|\/\*|<!--|--(?:\s|$)|;|\*|REM\b|echo\b|printf\b|if\b.*[({]|\{ ?echo)|\[Orca\b|=>|>&2|console\.|\bthrow new\b|\$\w+=|\\n'(?!$)|[Mm]anaged by Orca|[Gg]enerated by Orca|BEGIN Orca|END Orca/

/** SQL, a program or a script as a whole. */
const PROGRAM =
  /\bLIKE '|\binstr\(|\bCREATE (?:TABLE|INDEX|TRIGGER|VIRTUAL)\b|\bNew-[A-Z]\w+ -|\n\s*(?:const|let|var|function|export|import|if \(|return\b|async|for \(|\w+=\$\()/

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && typeof (value as Node).type === 'string'

/** A template as one text, with its values as {{host}} or {{value}}: "Orca on ${host}" is another computer's. */
function templateEdits(node: Node, code: string): NameEdit[] {
  const quasis = node.quasis as Node[]
  const expressions = node.expressions as Node[]
  let text = ''
  const pieces: { at: number; start: number; end: number }[] = []
  quasis.forEach((quasi, i) => {
    // Some parsers count the backtick or brace into the piece.
    const raw = (quasi.value as { raw: string }).raw
    const start = code.indexOf(raw, quasi.start)
    pieces.push({ at: text.length, start, end: start + raw.length })
    text += raw
    const expression = expressions[i]
    if (expression) {
      const named = /host|server|machine|distro|label/i.test(
        code.slice(expression.start, expression.end)
      )
      text += named ? '{{host}}' : '{{value}}'
    }
  })
  if (CODE_OR_MARK.test(text) || PROGRAM.test(text)) {
    return []
  }
  return bloomNameEdits(text).flatMap((edit) => {
    const piece = pieces.find(
      ({ at, start, end }) => edit.start >= at && edit.end <= at + end - start
    )
    return piece
      ? [
          {
            start: piece.start + edit.start - piece.at,
            end: piece.start + edit.end - piece.at,
            text: edit.text
          }
        ]
      : []
  })
}

function textEdits(node: Node, code: string, inTranslation: boolean): NameEdit[] {
  const raw = code.slice(node.start, node.end)
  // A name alone can be a folder, a key or an ID. In a translation it is a word.
  if ((!inTranslation && !/\s/.test(raw.trim())) || CODE_OR_MARK.test(raw.replace(/^['"]/, ''))) {
    return []
  }
  return bloomNameEdits(raw).map((edit) => ({
    ...edit,
    start: edit.start + node.start,
    end: edit.end + node.start
  }))
}

/** A pattern that reads a text of this app takes either name: the text may come from an older or another Orca. */
function patternEdits(node: Node, code: string): NameEdit[] {
  const raw = code.slice(node.start, node.end)
  return [...raw.matchAll(/(?<!\\\[)\b(an )?Orca\b(?= )/g)].map(
    ({ 0: found, 1: article, index }) => ({
      start: node.start + index,
      end: node.start + index + found.length,
      text: `${article ? 'an? ' : ''}(?:Orca|Bloom)`
    })
  )
}

/** The changes in one file, by place. `compared` holds texts the code looks for somewhere, which have to stay. */
export function bloomSourceEdits(
  file: string,
  code: string,
  compared: ReadonlySet<string> = new Set()
): NameEdit[] {
  if (!/\bOrca\b/.test(code) || NOT_THESE.some((pattern) => pattern.test(file))) {
    return []
  }
  const { program } = parseSync(file, code)
  const edits: NameEdit[] = []
  const visit = (value: unknown, looking: boolean, translating: boolean): void => {
    if (Array.isArray(value)) {
      value.forEach((each) => visit(each, looking, translating))
      return
    }
    if (
      !isNode(value) ||
      /^(?:TaggedTemplate|TS(?:Literal|Type|Interface|Enum)|Import|Export(?:All|Named)Decl)/.test(
        value.type
      )
    ) {
      if (isNode(value) && value.type === 'ExportNamedDeclaration') {
        visit(value.declaration, false, false)
      }
      return
    }
    switch (value.type) {
      case 'JSXText':
        edits.push(...textEdits(value, code, true))
        return
      case 'Literal':
        if (value.regex) {
          edits.push(...patternEdits(value, code))
        } else if (
          typeof value.value === 'string' &&
          !looking &&
          ![...compared].some((text) => (value.value as string).includes(text))
        ) {
          edits.push(...textEdits(value, code, translating))
        }
        return
      case 'TemplateLiteral':
        if (!looking) {
          const own = templateEdits(value, code)
          const words = code.slice(value.start, value.end)
          if (![...compared].some((text) => words.includes(text))) {
            edits.push(...own)
          }
        }
        visit(value.expressions, false, false)
        return
      case 'BinaryExpression':
        visit([value.left, value.right], /^[!=]==?$/.test(value.operator as string), false)
        return
      case 'SwitchCase':
        visit(value.test, true, false)
        visit(value.consequent, false, false)
        return
      case 'VariableDeclarator':
        if (!compared.has(`const ${(value.id as Node).name as string}`)) {
          visit(value.init, false, false)
        }
        return
      case 'Property':
        visit(value.value, false, translating)
        return
      case 'CallExpression':
      case 'NewExpression': {
        const callee = value.callee as Node
        const name = code.slice(callee.start, callee.end)
        visit(callee, false, false)
        if (name.startsWith('console.')) {
          return
        }
        const translates = /(?:^|\.)(?:t|\w*[tT]ranslate\w*)$/.test(name)
        // The first word of a translation is its key.
        const args = value.arguments as unknown[]
        visit(translates ? args.slice(1) : args, LOOKS_FOR.test(name), translates)
        return
      }
      default:
        for (const [key, each] of Object.entries(value)) {
          if (key !== 'type' && key !== 'start' && key !== 'end') {
            visit(each, looking && value.type === 'ConditionalExpression', translating)
          }
        }
    }
  }
  visit(program, false, false)
  return edits
}

/** What the code looks for in a text that names Orca; such a text keeps its words everywhere. */
export function comparedTexts(file: string, code: string): string[] {
  if (!/\bOrca\b/.test(code)) {
    return []
  }
  const found: string[] = []
  const add = (value: unknown): void => {
    const text = isNode(value) && value.type === 'Literal' ? value.value : null
    if (typeof text === 'string' && /\bOrca\b/.test(text) && /\s/.test(text)) {
      found.push(text)
    }
  }
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit)
      return
    }
    if (!isNode(value)) {
      return
    }
    if (value.type === 'BinaryExpression' && /^[!=]==?$/.test(value.operator as string)) {
      add(value.left)
      add(value.right)
    } else if (value.type === 'SwitchCase') {
      add(value.test)
    } else if (value.type === 'CallExpression') {
      const callee = value.callee as Node
      if (
        /\.(?:includes|startsWith|endsWith|indexOf|has)$/.test(code.slice(callee.start, callee.end))
      ) {
        ;(value.arguments as unknown[]).forEach(add)
      }
    }
    Object.values(value).forEach(visit)
  }
  visit(parseSync(file, code).program)
  return found
}

/** Constants the code looks for by name: `text.startsWith(NAME)`, `text === NAME`. */
const LOOKED_FOR_BY_NAME =
  /(?:\.(?:includes|startsWith|endsWith|indexOf|replaceAll)\(\s*|[!=]==\s*)([A-Z][A-Z\d]*_[A-Z\d_]+)\b(?!\.length)/g
/** A quick look, since only a few files need the slow one. */
const LOOKED_FOR =
  /(?:(?:includes|startsWith|endsWith|indexOf|has)\(|[!=]==|\bcase\b)\s*(?:'[^'\n]{0,300}\bOrca\b|"[^"\n]{0,300}\bOrca\b)/

// Walks by hand: a recursive readdir follows the links in node_modules in circles.
function sourceFiles(folder: string, kind = /(?<!\.test|\.fixture)\.[cm]?tsx?$/): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((each) => {
    const path = join(folder, each.name)
    if (each.isDirectory()) {
      return each.name === 'node_modules' ? [] : sourceFiles(path, kind)
    }
    return kind.test(each.name) ? [path] : []
  })
}

/** Every text and constant under src that the code recognises. */
export function allComparedTexts(root = resolve('.')): Set<string> {
  const found = new Set<string>()
  const folders = ['cli', 'main', 'preload', 'renderer', 'shared']
  for (const file of folders.flatMap((folder) => sourceFiles(join(root, 'src', folder)))) {
    const code = readFileSync(file, 'utf8')
    for (const [, name] of code.matchAll(LOOKED_FOR_BY_NAME)) {
      found.add(`const ${name}`)
    }
    if (code.includes('Orca') && LOOKED_FOR.test(code)) {
      comparedTexts(file, code).forEach((text) => found.add(text))
    }
  }
  return found
}

export function applyEdits(code: string, edits: readonly NameEdit[]): string {
  let result = ''
  let at = 0
  for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
    result += code.slice(at, edit.start) + edit.text
    at = edit.end
  }
  return result + code.slice(at)
}

/** One file of this folder with Bloom's name, or null where nothing changes. */
export function withBloomNamesInSource(
  id: string,
  code: string,
  compared: ReadonlySet<string>
): string | null {
  const file = relative(resolve('.'), id.replace(/\?.*$/, '')).split(sep).join('/')
  if (!/^src\/.*\.[cm]?tsx?$/.test(file)) {
    return null
  }
  const edits = bloomSourceEdits(file, code, compared)
  return edits.length > 0 ? applyEdits(code, edits) : null
}

/**
 * The compiled command line, which Vite does not build: rewrites its files in place. The app loads some of them too,
 * from folders in out/main; what stands in out/main itself and in its chunks comes from Vite.
 */
export function putBloomNamesInCli(outDir: string): void {
  const compared = allComparedTexts()
  const main = join(outDir, 'main')
  const loadedByApp = readdirSync(main, { withFileTypes: true })
    .filter((each) => each.isDirectory() && each.name !== 'chunks')
    .map((each) => join(main, each.name))
  for (const folder of [join(outDir, 'cli'), join(outDir, 'shared'), ...loadedByApp]) {
    for (const file of sourceFiles(folder, /\.js$/)) {
      const code = readFileSync(file, 'utf8')
      const source = relative(outDir, file).split(sep).join('/')
      const edits = bloomSourceEdits(`src/${source.replace(/\.js$/, '.ts')}`, code, compared)
      if (edits.length > 0) {
        writeFileSync(file, applyEdits(code, edits))
      }
    }
  }
}

let compared: ReadonlySet<string> | undefined

/** Before every other plugin, so that it reads the source as it is written. */
export function createBloomNameSourcePlugin(): Plugin {
  return {
    name: 'bloom-name-source',
    enforce: 'pre',
    transform(code, id) {
      if (!code.includes('Orca')) {
        return null
      }
      const named = withBloomNamesInSource(id, code, (compared ??= allComparedTexts()))
      return named === null ? null : { code: named, map: null }
    }
  }
}
