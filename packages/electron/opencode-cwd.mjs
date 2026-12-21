export const resolveManagedOpenCodeCwd = ({ env, homedir }) => {
  const configured = typeof env?.LING_OPENCODE_CWD === 'string'
    ? env.LING_OPENCODE_CWD.trim()
    : '';
  if (configured) {
    return configured;
  }

  const home = typeof homedir === 'function' ? homedir() : '';
  return typeof home === 'string' && home.trim() ? home : process.cwd();
};
