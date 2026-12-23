// iOS can reassign the data container UUID on update while keeping the embedded database.
export const iosWorkspace =
  /^(.*\/Containers\/Data\/Application)\/[a-fA-F0-9]{8}-(?:[a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12}\/Library\/Application Support\/LingEngine\/workspace$/;
