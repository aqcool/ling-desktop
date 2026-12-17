export default function clock(pi) {
  pi.registerCommand("clock", {
    description: "Show the current local time",
    async handler(_args, ctx) {
      ctx.ui.notify(new Date().toLocaleTimeString(), "info");
    },
  });
}
