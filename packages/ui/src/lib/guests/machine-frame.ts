import { guestFramePolicy } from '@ling/sdk';
import { guestMessageSchema } from '@ling/sdk/schemas';
import { z } from 'zod';

const MACHINE_FRAME_POLICY = guestFramePolicy(null)
  .replaceAll("'self' ", '')
  .replace(/frame-src [^;]*/, "frame-src 'none'");

const PAGE_POLICY = `<meta http-equiv="Content-Security-Policy" content="${MACHINE_FRAME_POLICY}">`;

const attributeText = (value: string): string => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

export const MACHINE_FRAME_PRESS_CHECK = 'press-check';
const PRESS_SETTLE_MS = 32;

const PAGE_PRESS_TRACKER = `<script>(() => {
  const { port1, port2 } = new MessageChannel();
  const send = port1.postMessage.bind(port1);
  const timeStamp = Object.getOwnPropertyDescriptor(Event.prototype, "timeStamp").get;
  const eventTime = Function.call.bind(timeStamp);
  const origin = performance.timeOrigin;
  addEventListener("pointerdown", (event) => {
    if (event.isTrusted) send(origin + eventTime(event));
  }, true);
  parent.postMessage("press-port", "*", [port2]);
})();</script>`;

// external: https://www.w3.org/TR/CSP3/#directive-frame-src A page's own policy does not stop it from navigating its frame; the policy of the document around the frame does.
export const machineFrameDocument = (page: string): string => `<!doctype html><html><head>${PAGE_POLICY}<meta name="color-scheme" content="light dark">`
  + '<style>html,body,iframe{display:block;width:100%;height:100%;margin:0;border:0;overflow:hidden}</style>'
  + `<script>
  let pressAt = -Infinity;
  let pressPort;
  let cancelCheck;
  let matchPress;
  addEventListener("message", (event) => {
    const page = document.querySelector("iframe")?.contentWindow;
    if (!page) return;
    if (event.source === page) {
      if (event.data === "press-port" && event.ports.length === 1) {
        if (!pressPort) {
          pressPort = event.ports[0];
          pressPort.onmessage = ({ data }) => {
            pressAt = data;
            matchPress?.();
          };
        }
        return;
      }
      parent.postMessage({ message: event.data, clicked: navigator.userActivation?.isActive === true }, "*");
    } else if (event.source === parent && event.data?.type === "${MACHINE_FRAME_PRESS_CHECK}") {
      cancelCheck?.();
      const { requestId, since, until } = event.data;
      const matches = () => since <= pressAt && pressAt <= until;
      const answer = (pressed) => parent.postMessage({ requestId, pressed }, "*");
      if (matches()) {
        answer(true);
        return;
      }
      const timer = setTimeout(() => {
        cancelCheck();
        answer(false);
      }, ${PRESS_SETTLE_MS});
      cancelCheck = () => {
        clearTimeout(timer);
        cancelCheck = matchPress = undefined;
      };
      matchPress = () => {
        if (!matches()) return;
        cancelCheck();
        answer(true);
      };
    } else if (event.source === parent) {
      page.postMessage(event.data, "*", event.ports);
    }
  });
</script></head>`
  + `<body><iframe sandbox="allow-scripts" srcdoc="${attributeText(`<!doctype html>${PAGE_POLICY}${PAGE_PRESS_TRACKER}${page}`)}"></iframe></body></html>`;

export const machineFrameMessageSchema = z.object({ message: guestMessageSchema, clicked: z.boolean() });
export const machineFramePressReplySchema = z.strictObject({ requestId: z.number().int(), pressed: z.boolean() });
