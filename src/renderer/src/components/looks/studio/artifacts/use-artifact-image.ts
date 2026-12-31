import { useContext } from 'react'
import type { NativeChatArtifact } from '#shared/native-chat/artifacts/native-chat-artifact'
import { filesystemPathToFileUri } from '#shared/file-links/file-uri-path'
import { classifyRemoteChatImageUrl } from '#shared/native-chat/media/remote-chat-image-url'
import { useLocalImageSrcResult } from '@/components/editor/document-images/useLocalImageSrc'
import { resolveNativeChatFileLink } from '@/components/native-chat/links/actions/native-chat-file-link'
import {
  NativeChatMarkdownImageOwnerContext,
  nativeChatTranscriptFileLinkContext,
  nativeChatTranscriptFilesContext
} from '@/components/native-chat/media/images/native-chat-markdown-image-owner'
import { chatImageAccess } from '@/lib/files/access/local-file-access'

const IMAGE_ACCESS = chatImageAccess()

/** The image's file, read with the chat's own access. One on the web is only loaded when asked for,
 *  as in the chat, so there is nothing to read for it. */
export function useArtifactImage(
  artifact: NativeChatArtifact,
  wanted: boolean
): ReturnType<typeof useLocalImageSrcResult> & { lost: boolean } {
  const src = artifact.kind === 'image' ? artifact.src : ''
  const owner = useContext(NativeChatMarkdownImageOwnerContext)
  const files = nativeChatTranscriptFilesContext(owner)
  const file =
    src && !classifyRemoteChatImageUrl(src)
      ? resolveNativeChatFileLink(src, nativeChatTranscriptFileLinkContext(owner))
      : null
  const read = useLocalImageSrcResult(
    wanted && file ? filesystemPathToFileUri(file.absolutePath) : undefined,
    file?.absolutePath ?? '',
    files?.connectionId,
    files,
    IMAGE_ACCESS
  )
  return { ...read, lost: wanted && file !== null && read.status === 'failed' }
}
