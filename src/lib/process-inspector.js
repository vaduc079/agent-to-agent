import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const processInspector = {
  isRunning(pid) {
    if (!Number.isInteger(pid) || pid <= 0) {
      return false;
    }

    try {
      process.kill(pid, 0);
      return true;
    } catch (error) {
      if (error.code === "ESRCH") {
        return false;
      }

      if (error.code === "EPERM") {
        return true;
      }

      throw error;
    }
  },
};

async function getParentPid(pid) {
  try {
    const { stdout } = await execFileAsync("ps", ["-o", "ppid=", "-p", String(pid)]);
    const ppid = parseInt(stdout.trim(), 10);
    return Number.isFinite(ppid) && ppid > 0 ? ppid : null;
  } catch {
    return null;
  }
}

export async function getAncestorPids(startPid) {
  const pids = [];
  let current = startPid;

  while (Number.isInteger(current) && current > 1) {
    pids.push(current);
    current = await getParentPid(current);
  }

  return pids;
}
