import { CRON_DEFAULT_GROUP_ID, OFF_PEAK_DEFAULT_GROUP_ID } from "@ling/shared";

/** 为已退役的系统分组保留历史任务入口。 */
export function getTaskGroupDisplayTitle(
  group: { id: string; title: string },
  legacyTitle: string,
) {
  return group.id === CRON_DEFAULT_GROUP_ID || group.id === OFF_PEAK_DEFAULT_GROUP_ID
    ? legacyTitle
    : group.title;
}
