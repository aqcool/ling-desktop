import { SearchField } from "@/components/ui/command.js";
import { ComposerSubmissionPendingContext } from "@/project-sidebar/ComposerSubmissionPendingContext.js";
import { ChatRemoteFolderSelection } from "@/project-sidebar/ChatRemoteFolderSelection.js";
import { ProjectIdentityHoverCard } from "@/project-sidebar/ProjectIdentityHoverCard.js";
import { remoteHostLabel } from "@/project-sidebar/RemoteHostSection.js";
import type { ReactNode } from "react";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button.js";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.js";
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group.js";
import {
  ChevronDownIcon,
  Cloud,
  FolderPlus,
  MessageCircle,
  Monitor,
  SearchIcon,
  X,
} from "lucide-react";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { cn } from "@/components/lib/utils.js";
import { logger } from "@/logger.js";
import { buildServerRemoteWorkspaceIdentity } from "@ling/shared";
import {
  TID_COMPOSER_PROJECT_DETACH,
  TID_COMPOSER_REMOTE_CONNECTION,
  TID_COMPOSER_WORK_OUTSIDE_PROJECT,
  TID_COMPOSER_WORKSPACE_TRIGGER,
} from "@ling/shared/test-ids";

import type { ProjectSidebarProps, RemoteProjectHost } from "@/project-sidebar/contract.js";
import { remoteHostIdFromWorkspaceIdentity } from "@/project-sidebar/contract.js";
import { ProjectCreation } from "@/project-sidebar/ProjectCreation.js";
import { ProjectFolderIcon } from "@/project-sidebar/ProjectFolderIcon.js";
import { projectKey } from "@/project-sidebar/view.js";
import { useProjectSelectionDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import { useLingSessionStore } from "@/store/lingSessionStore.js";

export function ProjectComposerMenu({
  workspacePath,
  workspaceIdentity,
  isWindowsDesktop,
  compactForRemoteControl = false,
  allowConversationWorkspaceSelection = true,
  allowConversationWorkspaceDetach = allowConversationWorkspaceSelection,
  onCreateTask,
  onSelectConversationWorkspace,
  allowRemoteWorkspace = true,
  onOpenRemoteWorkspace,
  containerClassName,
  triggerClassName,
  triggerIndicator,
  children,
}: {
  workspacePath: string;
  workspaceIdentity?: string;
  isWindowsDesktop?: boolean;
  compactForRemoteControl?: boolean;
  allowConversationWorkspaceSelection?: boolean;
  /** 是否显示项目 chip 的快捷脱离按钮；默认跟随非项目工作区选择能力。 */
  allowConversationWorkspaceDetach?: boolean;
  onCreateTask: ProjectSidebarProps["onCreateTask"];
  onSelectConversationWorkspace: () => void | Promise<void>;
  allowRemoteWorkspace?: boolean;
  onOpenRemoteWorkspace?: ProjectSidebarProps["onOpenRemoteWorkspace"];
  onConnectRemote?: ProjectSidebarProps["onConnectRemote"];
  onCancelRemote?: ProjectSidebarProps["onCancelRemoteProject"];
  /** 调用方局部调整 workspace chip 外层视觉，不改变普通会话默认样式。 */
  containerClassName?: string;
  /** 调用方局部调整 workspace trigger 视觉，不改变普通会话默认样式。 */
  triggerClassName?: string;
  /** 调用方局部替换尾部 indicator；普通会话继续使用默认 Lucide chevron。 */
  triggerIndicator?: ReactNode;
  children: (projectName: string) => ReactNode;
}) {
  const { intl } = useLingIntl();
  const [workspaceSearchQuery, setWorkspaceSearchQuery] = useState("");
  // Bugfix: Web 普通模式没有完整远程 workspace 会话链路，不能只依赖全局 feature visibility。
  // 这里叠加壳层能力开关，确保本地 Web 模式的空态菜单不会露出必然失败的远程连接入口。
  const canUseRemoteWorkspace = allowRemoteWorkspace && Boolean(onOpenRemoteWorkspace);
  const {
    allProjects,
    projects,
    availability,
    directory,
    deviceNames,
    error,
    service,
    remoteService,
    refresh,
  } = useProjectSelectionDirectory();
  const workspaceKey = workspaceIdentity?.trim() || workspacePath;
  const projectId = useLingSessionStore((state) => state.workspaces[workspaceKey]?.draftProjectId);
  const activeTaskId = useLingSessionStore((state) => state.workspaces[workspaceKey]?.activeTaskId);
  const createProjectTask: ProjectSidebarProps["onCreateTask"] = (request) =>
    onCreateTask(
      typeof request === "object"
        ? {
            ...request,
            // 远程目录确认曾遗漏草稿分组；两个项目入口必须从同一草稿 owner 读取组织意图。
            taskGroupId: !activeTaskId
              ? useLingSessionStore.getState().getWorkspaceState(workspacePath, workspaceIdentity)
                  .draftTaskGroupId
              : null,
          }
        : request,
    );
  const draftVersion = useLingSessionStore(
    (state) => state.workspaces[workspaceKey]?.draftFocusVersion,
  );
  // 草稿重建和聊天切换都会使旧返回意图失效，即使后来又回到同一路径也不能复活旧操作。
  const chatKey = JSON.stringify([workspaceKey, activeTaskId, projectId, draftVersion]);
  const currentChat = useRef({ key: chatKey });
  if (currentChat.current.key !== chatKey) currentChat.current = { key: chatKey };
  const chat = currentChat.current;
  const mounted = useRef(true);
  const operation = useRef(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const [connectedDevice, setConnectedDevice] = useState<{
    sourceServerId: string;
    host?: RemoteProjectHost;
    isCurrent(): boolean;
  } | null>(null);
  const setSubmissionPending = useContext(ComposerSubmissionPendingContext);
  const [pending, setPending] = useState(false);
  const [restoredChat, setRestoredChat] = useState<typeof chat | null>(null);
  useEffect(() => {
    setSubmissionPending?.(pending);
    return () => setSubmissionPending?.(false);
  }, [pending, chatKey, setSubmissionPending]);
  useEffect(() => {
    setPending(false);
  }, [chatKey]);
  const cancelSelection = () => {
    setRestoredChat(chat);
    operation.current++;
    setConnectedDevice(null);
    setPending(false);
    setSubmissionPending?.(false);
    setReturnFocus((version) => version + 1);
  };
  const [creatingOn, setCreatingOn] = useState<string | null>(null);
  const [projectMenu, setProjectMenu] = useState<{ chat: typeof chat; device: string } | null>(
    null,
  );
  const [returnFocus, setReturnFocus] = useState(0);
  // 旧连接弹窗在被动 effect 中释放焦点锁；layout 阶段聚焦会被拉回即将卸载的按钮。
  // 同轮清理结束后恢复原菜单焦点，不依赖延时，也不移动聊天草稿。
  useEffect(() => {
    if (returnFocus) {
      trigger.current?.focus();
      logger.debug("[ProjectComposerMenu] 返回聊天焦点", {
        restored: document.activeElement === trigger.current,
        inert: Boolean(trigger.current?.closest("[inert]")),
      });
    }
  }, [returnFocus]);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const addDevice = () => {
    setRestoredChat(null);
    const request = ++operation.current;
    const originalHosts = directory.hosts;
    let validatedHost: RemoteProjectHost | undefined;
    setConnectedDevice(null);
    setPending(true);
    setSubmissionPending?.(true);
    const isCurrent = () => {
      const draft = useLingSessionStore.getState().workspaces[workspaceKey];
      // Store 先提交、React 后渲染；迟到结果不能利用这一间隙复活旧草稿意图。
      return (
        mounted.current &&
        currentChat.current === chat &&
        operation.current === request &&
        draft?.activeTaskId === activeTaskId &&
        draft?.draftProjectId === projectId &&
        draft?.draftFocusVersion === draftVersion
      );
    };
    const accepted = onOpenRemoteWorkspace?.({
      completion: "device-management",
      returnTarget: {
        kind: "add-device",
        isCurrent,
        async canFinish(result) {
          if (!isCurrent()) return false;
          if (result.kind !== "connected" || !result.sourceServerId) return true;
          const hostId = remoteHostIdFromWorkspaceIdentity(
            buildServerRemoteWorkspaceIdentity({
              serverId: result.sourceServerId,
              workspacePath: "/",
            }),
          );
          const original = originalHosts.find((host) => host.id === hostId);
          // 后台等待期间已移除/换代的成员不能借显式继续重新登记；首次设备仍在确认目录时登记。
          if (!original) return true;
          const latest = await remoteService?.readDirectory();
          if (
            !isCurrent() ||
            !latest?.hosts.some(
              (host) => host.id === original.id && host.membershipId === original.membershipId,
            )
          )
            return false;
          validatedHost = original;
          return true;
        },
        onVisibilityChange(visible) {
          if (!isCurrent()) return;
          // 后台连接只保留返回意图；曾因门禁未随收起解除，原草稿无法继续本地工作。
          setPending(visible);
          setSubmissionPending?.(visible);
        },
        finish(result) {
          if (!isCurrent()) return;
          // 连接只证明设备可用；目录与项目仍未确定，不能提前解除原草稿的提交门禁。
          if (result.kind === "connected" && result.sourceServerId) {
            setPending(true);
            setSubmissionPending?.(true);
            setConnectedDevice({
              sourceServerId: result.sourceServerId,
              host: validatedHost,
              isCurrent,
            });
          } else {
            if (result.kind === "cancelled" && !result.background) setRestoredChat(chat);
            setPending(false);
            setSubmissionPending?.(false);
          }
          if (result.kind === "cancelled" && !result.background)
            setReturnFocus((version) => version + 1);
        },
      },
    });
    if (accepted === false) cancelSelection();
  };
  const currentDevice = connectedDevice?.isCurrent() ? connectedDevice : null;
  const hostId = workspaceIdentity ? remoteHostIdFromWorkspaceIdentity(workspaceIdentity) : null;
  const currentDeviceId = hostId ?? "local";
  // 目录可以属于多个项目，只用设备与草稿项目身份判断归属。
  const currentProject = projects.find(
    (project) => project.id === projectId && project.hostId === currentDeviceId,
  );
  const isConversationWorkspace = !currentProject;
  const menuOpen = projectMenu?.chat === chat;
  const selectedDeviceId = menuOpen ? projectMenu.device : currentDeviceId;
  const previewingDevice = selectedDeviceId !== currentDeviceId;
  const canDetachProject =
    !previewingDevice &&
    !hostId &&
    allowConversationWorkspaceSelection &&
    allowConversationWorkspaceDetach &&
    !isConversationWorkspace;
  const devices = useMemo(() => {
    const names = new Map([["local", intl.formatMessage({ id: "chat.empty.localDevice" })]]);
    for (const host of directory.hosts) names.set(host.id, remoteHostLabel(host));
    for (const [serverId, label] of deviceNames) {
      const id = remoteHostIdFromWorkspaceIdentity(
        buildServerRemoteWorkspaceIdentity({ serverId, workspacePath: "/" }),
      );
      if (id && label) names.set(id, label);
    }
    return names;
  }, [deviceNames, directory.hosts, intl]);
  const deviceLabel = devices.get(selectedDeviceId) ?? selectedDeviceId;
  const openProjects = (device: string) => {
    setWorkspaceSearchQuery("");
    setProjectMenu({ chat, device });
  };
  const visibleProjects = useMemo(() => {
    const query = workspaceSearchQuery.trim().toLowerCase();
    return projects.filter(
      (project) =>
        (compactForRemoteControl || project.hostId === selectedDeviceId) &&
        [
          project.name,
          ...(compactForRemoteControl ? [devices.get(project.hostId) ?? ""] : []),
          ...project.roots.map((root) => root.rootPath),
        ].some((text) => text.toLowerCase().includes(query)),
    );
  }, [projects, workspaceSearchQuery, compactForRemoteControl, devices, selectedDeviceId]);
  const currentWorkspaceTitle =
    !previewingDevice && currentProject
      ? currentProject.name
      : intl.formatMessage({ id: "chat.empty.selectProject" });
  const currentWorkspaceIconClassName = cn(
    "size-4 text-foreground-subtle transition-opacity",
    // Bugfix: 关闭按钮和项目图标占用同一位置。只有允许脱离项目时才隐藏底层图标，
    // 否则 X 会直接叠在图标上；定时任务禁用该能力时则让项目图标保持可见。
    canDetachProject &&
      "group-hover/workspace-chip:opacity-0 group-focus-within/workspace-chip:opacity-0",
  );

  const remoteAction = canUseRemoteWorkspace ? (
    <DropdownMenuItem data-testid={TID_COMPOSER_REMOTE_CONNECTION} onSelect={addDevice}>
      <Cloud className="size-4 text-foreground-subtle" />
      {intl.formatMessage({ id: "chat.empty.newRemoteConnection" })}
    </DropdownMenuItem>
  ) : null;
  const menu = (
    <DropdownMenu
      open={menuOpen}
      onOpenChange={(open) => (open ? openProjects(currentDeviceId) : setProjectMenu(null))}
    >
      <div
        className={cn(
          "group/workspace-chip relative flex min-w-0 items-center rounded-full hover:bg-surface-hover focus-within:bg-surface-hover",
          containerClassName,
        )}
      >
        {canDetachProject ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="pointer-events-none absolute left-1 z-10 rounded-full text-foreground-subtle opacity-0 transition-opacity group-hover/workspace-chip:pointer-events-auto group-hover/workspace-chip:opacity-100 group-focus-within/workspace-chip:pointer-events-auto group-focus-within/workspace-chip:opacity-100"
            aria-label={intl.formatMessage({ id: "chat.empty.detachProject" })}
            data-testid={TID_COMPOSER_PROJECT_DETACH}
            onClick={(event) => {
              event.stopPropagation();
              void Promise.resolve(onSelectConversationWorkspace());
            }}
          >
            <X className="size-3.5" />
          </Button>
        ) : null}
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="default"
            className={cn(
              "min-w-0 shrink rounded-full bg-transparent text-ui-base/relaxed text-foreground-subtle hover:bg-transparent",
              // Bugfix: 远程控制页面空态文案区域更窄，workspacePath 过长会把同一行挤坏。
              // 这里在远控模式收紧菜单触发按钮宽度，让超长路径在按钮内走省略号。
              compactForRemoteControl ? "max-w-44 pl-3 pr-2" : "max-w-60 px-2",
              triggerClassName,
            )}
            ref={compactForRemoteControl ? trigger : undefined}
            title={currentWorkspaceTitle}
            aria-label={intl.formatMessage({ id: "chat.empty.workspaceMenu" })}
            data-testid={TID_COMPOSER_WORKSPACE_TRIGGER}
          >
            {compactForRemoteControl && hostId ? (
              <Cloud className={currentWorkspaceIconClassName} />
            ) : (
              <ProjectFolderIcon
                rootCount={previewingDevice ? 0 : (currentProject?.roots.length ?? 0)}
                className={currentWorkspaceIconClassName}
              />
            )}
            <span className="block max-w-full truncate">{currentWorkspaceTitle}</span>
            {triggerIndicator ?? <ChevronDownIcon className="size-3 text-foreground-subtle" />}
          </Button>
        </DropdownMenuTrigger>
      </div>
      <DropdownMenuContent
        data-testid="composer-project-menu"
        align="start"
        side="top"
        // 菜单向上展开会覆盖标题栏；原生拖拽区会吞掉点击，需将整个菜单排除拖拽命中。
        className="flex w-72 max-w-[calc(100vw-2rem)] flex-col p-0 [app-region:no-drag]"
      >
        <div
          data-slot="command-input-wrapper"
          className="shrink-0 p-1 border-b border-border"
          onKeyDown={(event) => event.stopPropagation()}
        >
          <InputGroup className="h-8 border-0 !bg-transparent hover:border-input-border-hover ">
            <SearchField
              data-slot="command-input"
              value={workspaceSearchQuery}
              placeholder={intl.formatMessage({
                id: compactForRemoteControl
                  ? "chat.empty.workspaceSearchPlaceholder"
                  : "settings.scope.searchProjects",
              })}
              onChange={(event) => setWorkspaceSearchQuery(event.target.value)}
              className="w-full text-ui-base/relaxed text-foreground outline-hidden placeholder:text-foreground-subtlest disabled:cursor-not-allowed disabled:opacity-50"
            />
            <InputGroupAddon>
              <SearchIcon className="size-4 shrink-0 text-foreground-subtlest" />
            </InputGroupAddon>
          </InputGroup>
        </div>
        <div className="flex min-h-0 flex-col p-1">
          {error ? (
            <div role="alert" className="px-2 py-2 text-ui-base text-destructive">
              {error}
            </div>
          ) : null}
          <div className="min-h-0 max-h-60 overflow-y-auto">
            {visibleProjects.map((project) => {
              const state = availability.get(projectKey(project));
              const isRemoteWorkspace = compactForRemoteControl && project.hostId !== "local";
              const disabled = state?.online === false;
              const remoteHost = directory.hosts.find((host) => host.id === project.hostId);
              const deviceName = remoteHost && devices.get(project.hostId);
              return (
                <ProjectIdentityHoverCard
                  key={projectKey(project)}
                  host={remoteHost}
                  title={project.name}
                  deviceName={deviceName}
                  paths={project.roots.map((root) => root.rootPath)}
                  anchorToMenu
                  contentClassName="z-[60]"
                >
                  <span className="block min-w-0">
                    <DropdownMenuCheckboxItem
                      data-project-id={project.id}
                      data-project-host={project.hostId}
                      data-project-name={project.name}
                      checked={currentProject === project}
                      disabled={disabled}
                      onSelect={() => {
                        logger.info("[ProjectComposerMenu] 选择项目", {
                          projectId: project.id,
                          hostId: project.hostId,
                        });
                        createProjectTask({
                          projectId: project.id,
                          hostId: project.hostId,
                          remoteProjectMembershipId: remoteHost?.membershipId,
                        });
                      }}
                    >
                      {isRemoteWorkspace ? (
                        <Cloud className="size-4 text-foreground-subtle" />
                      ) : (
                        <ProjectFolderIcon
                          rootCount={project.roots.length}
                          className="size-4 text-foreground-subtle"
                        />
                      )}
                      {/* 不同字号按框居中会让设备名基线上浮；文字单独对齐基线，外层图标仍居中。 */}
                      <span className="flex min-w-0 flex-1 items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate">{project.name}</span>
                        {compactForRemoteControl && deviceName ? (
                          <span
                            data-testid="composer-project-device"
                            className="max-w-36 truncate text-ui-sm text-remote-foreground-muted"
                          >
                            {deviceName}
                          </span>
                        ) : null}
                      </span>
                      {disabled ? (
                        <span className="text-ui-xs text-foreground-subtlest">
                          {intl.formatMessage({ id: "project.offline" })}
                        </span>
                      ) : null}
                    </DropdownMenuCheckboxItem>
                  </span>
                </ProjectIdentityHoverCard>
              );
            })}
            {visibleProjects.length === 0 && !error ? (
              <div className="px-2 py-2 text-ui-base text-foreground-subtlest">
                {intl.formatMessage({ id: "chat.empty.workspaceSearchEmpty" })}
              </div>
            ) : null}
          </div>

          <div className="shrink-0">
            <DropdownMenuSeparator />
            {/* 项目创建依赖共享服务，不能受本机原生打开文件夹的能力开关限制。 */}
            <DropdownMenuItem
              data-testid="composer-create-project"
              disabled={!service || !remoteService}
              onSelect={() => setCreatingOn(selectedDeviceId)}
            >
              <FolderPlus className="size-4 text-foreground-subtle" />
              <span>{intl.formatMessage({ id: "project.create" })}</span>
            </DropdownMenuItem>
            {compactForRemoteControl ? remoteAction : null}
            {allowConversationWorkspaceSelection && selectedDeviceId === "local" ? (
              <DropdownMenuCheckboxItem
                data-testid={TID_COMPOSER_WORK_OUTSIDE_PROJECT}
                checked={isConversationWorkspace}
                onSelect={() => void Promise.resolve(onSelectConversationWorkspace())}
              >
                <MessageCircle className="size-4 text-foreground-subtle" />
                <span>{intl.formatMessage({ id: "chat.empty.workOutsideProject" })}</span>
              </DropdownMenuCheckboxItem>
            ) : null}
          </div>
        </div>
      </DropdownMenuContent>
      {restoredChat === chat ? (
        <span
          role="status"
          data-testid="chat-restored-target"
          className="min-w-0 truncate px-2 text-ui-sm text-foreground-subtle"
        >
          {intl.formatMessage(
            { id: "chat.remoteFolder.restored" },
            {
              device: devices.get(currentDeviceId) ?? currentDeviceId,
              project:
                currentProject?.name ?? intl.formatMessage({ id: "chat.empty.workOutsideProject" }),
            },
          )}
        </span>
      ) : null}
      {currentDevice && service && remoteService ? (
        <ChatRemoteFolderSelection
          request={currentDevice}
          service={service}
          remoteService={remoteService}
          onCreateTask={createProjectTask}
          onClose={cancelSelection}
        />
      ) : null}
      {/* 连接成功仍由目录流程交付聊天；普通创建在同一草稿中选中保存后的项目。 */}
      {creatingOn && service && remoteService ? (
        <ProjectCreation
          workspacePath={workspacePath}
          workspaceIdentity={workspaceIdentity}
          onCreateTask={createProjectTask}
          projects={allProjects}
          directory={directory}
          service={service}
          remoteService={remoteService}
          defaultDeviceId={creatingOn}
          isWindowsDesktop={isWindowsDesktop}
          allowDeviceManagement={canUseRemoteWorkspace}
          onOpenRemoteWorkspace={onOpenRemoteWorkspace}
          onClose={() => setCreatingOn(null)}
          onSaved={refresh}
        />
      ) : null}
    </DropdownMenu>
  );
  return (
    <>
      {!compactForRemoteControl ? (
        // 两个模态菜单在退场与展开时会争用页面点击锁，设备菜单只负责移交给项目菜单。
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              data-testid="composer-device-trigger"
              ref={trigger}
              title={deviceLabel}
              aria-label={intl.formatMessage({ id: "project.device" }) + " " + deviceLabel}
              className={cn(
                "min-w-0 max-w-44 rounded-full text-foreground-subtle",
                selectedDeviceId !== "local" && "shrink",
              )}
            >
              {selectedDeviceId === "local" ? <Monitor /> : <Cloud />}
              <span className="truncate">{deviceLabel}</span>
              <ChevronDownIcon className="size-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            className="w-60 [app-region:no-drag]"
            onCloseAutoFocus={(event) => {
              if (menuOpen) event.preventDefault();
            }}
          >
            {Array.from(devices, ([id, label]) => {
              const status = directory.hosts.find((host) => host.id === id)?.connectionStatus;
              return (
                <DropdownMenuCheckboxItem
                  key={id}
                  checked={id === currentDeviceId}
                  onSelect={() => openProjects(id)}
                >
                  {id === "local" ? <Monitor /> : <Cloud />}
                  <span className="min-w-0 flex-1 truncate" title={label}>
                    {label}
                  </span>
                  {status && status !== "online" ? (
                    <span className="text-ui-sm text-remote-foreground-muted">
                      {intl.formatMessage({ id: `project.deviceStatus.${status}` })}
                    </span>
                  ) : null}
                </DropdownMenuCheckboxItem>
              );
            })}
            {remoteAction ? <DropdownMenuSeparator /> : null}
            {remoteAction}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {menu}
      {!previewingDevice && children(currentWorkspaceTitle)}
    </>
  );
}
