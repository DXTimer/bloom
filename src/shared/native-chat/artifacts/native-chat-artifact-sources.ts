// Finds what a message draws as a page or an image, with the transcript's own Markdown steps.
import type { Nodes, Root } from 'mdast'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { commentMarkdownRemarkPlugins } from '../../markdown/comment-markdown-remark-plugins'
import { remarkSpacedFileDestinations } from '../../markdown/remark-spaced-file-destinations'
import { remarkWindowsPaths } from '../../markdown/remark-windows-paths'
import { remarkNativeChatFileDestinations } from '../file-access/native-chat-markdown-file-destinations'
import type { NativeChatBlock } from '../native-chat-types'
import {
  NATIVE_CHAT_VISUAL_DIRECTIVE_MARKER,
  parseNativeChatVisualDirectiveLine
} from '../visuals/native-chat-visual-directive'
import type { NativeChatArtifactSource } from './native-chat-artifact'

/** Text without any of these draws neither, so most messages are never parsed. */
const MAY_SHOW = /::orca-visual\{|!\[|<img\b|\.(?:png|jpe?g|gif|webp|svg|avif|bmp|ico)\b/i
const IMG_TAG = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>/gi
const ALT = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i

const createProcessor = () =>
  unified()
    .use(remarkParse)
    .use(commentMarkdownRemarkPlugins)
    .use(remarkSpacedFileDestinations)
    .use(remarkWindowsPaths)
    .use(remarkNativeChatFileDestinations)
let processor: ReturnType<typeof createProcessor> | null = null

function markdownSources(markdown: string): NativeChatArtifactSource[] {
  if (!MAY_SHOW.test(markdown)) {
    return []
  }
  processor ??= createProcessor()
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: every step above keeps the mdast root it is given.
  const tree = processor.runSync(processor.parse(markdown)) as Root
  const definitions = new Map<string, string>()
  const found: NativeChatArtifactSource[] = []
  const image = (src: string | undefined, alt: string | null | undefined): void => {
    // Written into the message itself, such an image has no file to show again.
    if (src && !/^data:/i.test(src)) {
      found.push({ kind: 'image', src, title: alt?.trim() || null })
    }
  }
  const defined = (node: Nodes): void => {
    if (node.type === 'definition') {
      definitions.set(node.identifier, node.url)
    }
    if ('children' in node) {
      node.children.forEach(defined)
    }
  }
  const visit = (node: Nodes): void => {
    if (node.type === 'image') {
      image(node.url, node.alt)
    } else if (node.type === 'imageReference') {
      image(definitions.get(node.identifier), node.alt)
    } else if (node.type === 'html') {
      for (const [tag, double, single] of node.value.matchAll(IMG_TAG)) {
        const alt = ALT.exec(tag)
        image(double ?? single, alt?.[1] ?? alt?.[2])
      }
    } else if (node.type === 'paragraph' && node.position) {
      // A visual's line can stand in a paragraph with text around it.
      const written = markdown.slice(node.position.start.offset, node.position.end.offset)
      if (written.includes(NATIVE_CHAT_VISUAL_DIRECTIVE_MARKER)) {
        for (const line of written.split('\n')) {
          const page = parseNativeChatVisualDirectiveLine(line)
          if (page) {
            found.push({ kind: 'page', ...page })
          }
        }
      }
    }
    if ('children' in node) {
      node.children.forEach(visit)
    }
  }
  defined(tree)
  visit(tree)
  return found
}

/** In the order the message shows them. */
export function nativeChatArtifactSources(
  blocks: readonly NativeChatBlock[]
): NativeChatArtifactSource[] {
  return blocks.flatMap((block): NativeChatArtifactSource[] => {
    if (block.type === 'text') {
      return markdownSources(block.text)
    }
    const src = block.type === 'image-ref' ? block.url?.trim() || block.path : undefined
    return src && !/^(?:data|blob):/i.test(src) ? [{ kind: 'image', src, title: null }] : []
  })
}
