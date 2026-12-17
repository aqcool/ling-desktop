export function activate(ctx) {
  const publish = ({ workspace, sessionId }, tasks) =>
    ctx.slots.update("jobs", { tasks }, { workspace, sessionId });
  const task = {
    id: "build",
    title: "Build probe",
    status: "running",
    progress: 35,
    action: "cancel",
  };
  function show(sessions) {
    for (const session of sessions) {
      if (!session.isDraft && session.sessionId === "ses_monitor_probe") publish(session, [task]);
    }
  }
  ctx.commands.register("control", ({ scope, args }) => {
    if (args.taskId !== task.id) throw new Error("Wrong task");
    publish(
      scope,
      args.action === "cancel" ? [{ ...task, status: "cancelled", action: "retry" }] : [],
    );
  });
  ctx.workbench.onDidChange(({ sessions }) => show(sessions));
}
