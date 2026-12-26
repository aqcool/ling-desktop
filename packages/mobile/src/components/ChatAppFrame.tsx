'use dom';
import type { DOMProps } from 'expo/dom';
import { useEffect, useRef, useState } from 'react';
import type { McpAppView } from '../../../ui/src/lib/opencode/mcp-apps';
import type { McpAppCallResult, McpAppResource, JsonValue } from '../../../ui/src/lib/opencode/model';
import {
  MCP_APP_SANDBOX,
  createMcpAppBridge,
  mcpAppDocument,
  readMcpAppMessage,
  MCP_APP_MAX_HEIGHT,
  MCP_APP_INITIAL_HEIGHT,
} from '../../../ui/src/lib/mcpApps/host';

type Props = {
  dom?: DOMProps;
  resource: McpAppResource;
  view: McpAppView;
  locale: string;
  dark: boolean;
  version: string;
  call: (name: string, args: Record<string, JsonValue>) => Promise<McpAppCallResult>;
  read: (uri: string) => Promise<McpAppResource>;
  link: (url: string) => Promise<void>;
  message: (text: string) => Promise<void>;
  fail: () => Promise<void>;
};
export default function ChatAppFrame(props: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [height, resize] = useState(MCP_APP_INITIAL_HEIGHT);
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const { resource, view } = latest.current;
    const app = mcpAppDocument(resource, view.resourceUri);
    if (!app) {
      void latest.current.fail();
      return;
    }
    let mounted = true;
    const bridge = createMcpAppBridge({
      document: app,
      view,
      post: (msg) => {
        if (mounted) frame.contentWindow?.postMessage(msg, '*');
      },
      host: {
        call: (name, args) => latest.current.call(name, args),
        read: (uri) => latest.current.read(uri),
        openLink: (url) => void latest.current.link(url),
        message: (text) => void latest.current.message(text),
        userActivated: () => document.activeElement === frame && navigator.userActivation?.isActive === true,
        requestDisplayMode: () => 'inline',
        resize: (n) => resize(Math.min(MCP_APP_MAX_HEIGHT, Math.max(80, n))),
        log: () => {},
        context: () => ({
          platform: 'mobile',
          deviceCapabilities: { touch: true, hover: false },
          theme: props.dark ? 'dark' : 'light',
          locale: props.locale,
          displayMode: 'inline',
          availableDisplayModes: ['inline'],
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          styles: { variables: {} },
          containerDimensions: { width: frame.clientWidth, maxHeight: MCP_APP_MAX_HEIGHT },
        }),
        version: props.version,
      },
    });
    const listen = (event: MessageEvent) => {
      if (!mounted || event.source !== frame.contentWindow) return;
      const message = readMcpAppMessage(event);
      if (message) void bridge.receive(message);
    };
    window.addEventListener('message', listen);
    frame.srcdoc = app.html;
    return () => {
      window.removeEventListener('message', listen);
      bridge.teardown();
      mounted = false;
    };
  }, [props.view.server, props.view.resourceUri, props.view.key, props.version, props.locale, props.dark]);
  return (
    <iframe
      title={props.view.server}
      ref={ref}
      sandbox={MCP_APP_SANDBOX}
      referrerPolicy="no-referrer"
      style={{ width: '100%', display: 'block', border: 0, height }}
    />
  );
}
