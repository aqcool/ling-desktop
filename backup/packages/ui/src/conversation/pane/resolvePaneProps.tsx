import type { SessionPaneProps } from "./paneSupport.js";

export function resolvePaneProps(props: SessionPaneProps) {
  const {
    readOnly: workspaceReadOnly = false,
    readOnlyReason: workspaceReadOnlyReason,
    allowWorkspaceFileRewind = false,
    selectionSideChat = false,
    activeSelectionSideChatSessionId = null,
    isDesktop = false,
    compactForRemoteControl = false,
    focused = true,
    allowEscapeStopOutsidePane = false,
    conversationFindQuery = "",
    conversationFindActiveIndex = -1,
    conversationFindNavigationRequestId = 0,
    ...rest
  } = props;
  return {
    ...rest,
    workspaceReadOnly,
    workspaceReadOnlyReason,
    allowWorkspaceFileRewind,
    selectionSideChat,
    activeSelectionSideChatSessionId,
    isDesktop,
    compactForRemoteControl,
    focused,
    allowEscapeStopOutsidePane,
    conversationFindQuery,
    conversationFindActiveIndex,
    conversationFindNavigationRequestId,
  };
}
