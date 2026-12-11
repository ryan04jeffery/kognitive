import {
  chatPageSchema,
  type ChatChannel,
  type ChatMessage,
  type ChatPage,
} from '@auction-house/shared'
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query'
import { useSignedInSession } from '@/features/session/session'
import { api, sandboxPath } from '@/lib/api'

export const chatKey = (sandboxId: string, channel: ChatChannel) =>
  ['chat', sandboxId, channel] as const

/** History pages are fetched newest-first; page 0 is the latest and receives live messages. */
export function useChatHistory(channel: ChatChannel, enabled = true) {
  const { sandboxId, token } = useSignedInSession()
  return useInfiniteQuery({
    queryKey: chatKey(sandboxId, channel),
    enabled,
    initialPageParam: null as string | null,
    getNextPageParam: (last: ChatPage) => last.nextCursor,
    queryFn: async ({ pageParam, signal }) => {
      const query = pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''
      return chatPageSchema.parse(
        await api(sandboxPath(sandboxId, `/chat/${channel}${query}`), { token, signal }),
      )
    },
    // Live messages keep it fresh; never refetch underneath the user.
    staleTime: Infinity,
  })
}

/** Appends a message to the cached latest page, ignoring duplicates (the sender also gets the broadcast). */
export function appendChatMessage(
  queryClient: QueryClient,
  sandboxId: string,
  message: ChatMessage,
) {
  queryClient.setQueryData<InfiniteData<ChatPage, string | null>>(
    chatKey(sandboxId, message.channel),
    (data) => {
      if (!data) return data
      const [latest, ...older] = data.pages
      if (!latest || latest.messages.some((m) => m.id === message.id)) return data
      return { ...data, pages: [{ ...latest, messages: [...latest.messages, message] }, ...older] }
    },
  )
}

export function useSendMessage(channel: ChatChannel) {
  const { sandboxId, token } = useSignedInSession()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: string) =>
      api<ChatMessage>(sandboxPath(sandboxId, `/chat/${channel}`), {
        method: 'POST',
        token,
        body: { body },
      }),
    onSuccess: (message) => appendChatMessage(queryClient, sandboxId, message),
  })
}

export interface MessageGroup {
  key: string
  author: ChatMessage['author']
  messages: ChatMessage[]
}

const GROUP_GAP_MS = 5 * 60_000

/** Groups consecutive messages by the same author sent within five minutes of each other. */
export function groupMessages(messages: ChatMessage[]): MessageGroup[] {
  const groups: MessageGroup[] = []
  for (const message of messages) {
    const last = groups.at(-1)
    const previous = last?.messages.at(-1)
    const sameRun =
      last &&
      previous &&
      last.author.id === message.author.id &&
      Date.parse(message.createdAt) - Date.parse(previous.createdAt) < GROUP_GAP_MS
    if (sameRun) last.messages.push(message)
    else groups.push({ key: message.id, author: message.author, messages: [message] })
  }
  return groups
}
