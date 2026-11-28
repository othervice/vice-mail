import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { senderIpc, type MessageView, type TrustedSender } from "../../services/ipc";

/**
 * Stage 24 (decision 0092): the senders the user trusts despite a warning that they may not be
 * genuine (synchronised). `contactsChanged` refreshes the list in every window.
 */
export const trustedSendersQueryKey = ["trustedSenders"] as const;

/** `enabled: false` while nothing needs the list (a message without warning). */
export function useTrustedSenders(enabled = true) {
  return useQuery({ queryKey: trustedSendersQueryKey, queryFn: () => senderIpc.list(), enabled });
}

/** The cached views of messages from `address` take the new state at once (no new rendering). */
function patchViews(queryClient: QueryClient, address: string, trusted: boolean): void {
  queryClient.setQueriesData<MessageView>({ queryKey: ["message"] }, (view) =>
    view?.senderCheck?.address === address ? { ...view, senderCheck: { ...view.senderCheck, trusted } } : view,
  );
}

/** Trusts (`trusted: true`) or no longer trusts one address; the answer is the whole list. */
export function useSetSenderTrusted() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ address, trusted }: { address: string; trusted: boolean }): Promise<TrustedSender[]> =>
      trusted ? senderIpc.trust(address) : senderIpc.untrust(address),
    onSuccess: (list, { address, trusted }) => {
      queryClient.setQueryData(trustedSendersQueryKey, list);
      patchViews(queryClient, address, trusted);
    },
  });
}

/** Whether `address` is trusted: the list where it is loaded (it follows other windows and devices), else the view's flag. */
export function isTrusted(list: readonly TrustedSender[] | undefined, address: string, fallback: boolean): boolean {
  return list ? list.some((entry) => entry.address === address) : fallback;
}
