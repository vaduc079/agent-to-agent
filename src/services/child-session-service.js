import { processInspector as defaultProcessInspector } from "../lib/process-inspector.js";
import { assertValidChildName } from "../lib/child-name.js";

function serializeError(error) {
  return {
    message: error.message,
    code: error.code ?? null,
    exitCode: error.exitCode ?? null,
    stderr: error.stderr ?? null,
  };
}

function createRunningError(name) {
  const error = new Error(`Child "${name}" is already running.`);
  error.code = "CHILD_ALREADY_RUNNING";
  return error;
}

function shouldRecoverFromExistingLock(lockData, processInspector) {
  const lockPid = lockData?.pid;
  const hasLockPid = Number.isInteger(lockPid);
  if (!hasLockPid) {
    return true;
  }

  return !processInspector.isRunning(lockPid);
}

export class ChildSessionService {
  constructor({
    store,
    parentResolver,
    adapterFactory,
    processInspector = defaultProcessInspector,
    pid = process.pid,
    now = () => new Date().toISOString(),
  }) {
    this.store = store;
    this.parentResolver = parentResolver;
    this.adapterFactory = adapterFactory;
    this.processInspector = processInspector;
    this.pid = pid;
    this.now = now;
  }

  async registerChild({ name, label, backend = "codex", cwd, env }) {
    assertValidChildName(name);
    const parentContext = await this.parentResolver.resolve({ cwd, env });

    return this.store.createChild(parentContext, {
      name,
      label,
      backend,
    });
  }

  async listChildren({ cwd, env } = {}) {
    const parentContext = await this.parentResolver.resolve({ cwd, env });
    const children = await this.store.listChildren(parentContext);
    const recoveredChildren = [];

    for (const child of children) {
      const nextChild = await this.recoverStaleChildIfNeeded(parentContext, child);
      recoveredChildren.push(nextChild);
    }

    return {
      parentContext,
      children: recoveredChildren,
    };
  }

  async sendToChild({ name, prompt, cwd, env }) {
    assertValidChildName(name);
    const parentContext = await this.parentResolver.resolve({ cwd, env });
    const startedAt = this.now();
    const lockData = {
      pid: this.pid,
      startedAt,
    };
    await this.acquireChildLock(parentContext, name, lockData);

    let runningChild = null;
    try {
      const child = await this.store.getChild(parentContext, name);
      const preparedChild = await this.recoverStaleChildIfNeeded(parentContext, child);

      if (preparedChild.status === "running") {
        throw createRunningError(name);
      }

      runningChild = {
        ...preparedChild,
        status: "running",
        runningPid: this.pid,
        runningStartedAt: startedAt,
        lastError: null,
        updatedAt: startedAt,
      };

      await this.store.updateChild(parentContext, name, runningChild);

      const adapter = this.adapterFactory(preparedChild.backend);
      const hasExistingSession = preparedChild.backendSessionId != null;
      const adapterResult = hasExistingSession
        ? await adapter.resumeSession({
            cwd: parentContext.cwd,
            backendSessionId: preparedChild.backendSessionId,
            prompt,
          })
        : await adapter.startSession({
            cwd: parentContext.cwd,
            prompt,
          });

      const finishedAt = this.now();
      const completedChild = {
        ...runningChild,
        status: "idle",
        backendSessionId: adapterResult.backendSessionId ?? preparedChild.backendSessionId,
        lastRunAt: finishedAt,
        lastError: null,
        runningPid: null,
        runningStartedAt: null,
        updatedAt: finishedAt,
      };

      await this.store.updateChild(parentContext, name, completedChild);
      await this.store.appendRun(parentContext, {
        childName: name,
        pid: this.pid,
        startedAt,
        finishedAt,
        status: "success",
        error: null,
      });

      return {
        parentContext,
        child: completedChild,
        response: adapterResult.response,
      };
    } catch (error) {
      if (runningChild == null) {
        throw error;
      }

      const finishedAt = this.now();
      const failedChild = {
        ...runningChild,
        status: "idle",
        lastRunAt: finishedAt,
        lastError: serializeError(error),
        runningPid: null,
        runningStartedAt: null,
        updatedAt: finishedAt,
      };

      await this.store.updateChild(parentContext, name, failedChild);
      await this.store.appendRun(parentContext, {
        childName: name,
        pid: this.pid,
        startedAt,
        finishedAt,
        status: "error",
        error: serializeError(error),
      });

      throw error;
    } finally {
      await this.store.releaseChildLock(parentContext, name);
    }
  }

  async recoverStaleChildIfNeeded(parentContext, child) {
    const isRunning = child.status === "running";
    if (!isRunning) {
      return child;
    }

    const hasRunningPid = Number.isInteger(child.runningPid);
    const processIsAlive = hasRunningPid && this.processInspector.isRunning(child.runningPid);
    if (processIsAlive) {
      return child;
    }

    const recoveredChild = {
      ...child,
      status: "idle",
      runningPid: null,
      runningStartedAt: null,
      updatedAt: this.now(),
    };

    await this.store.updateChild(parentContext, child.name, recoveredChild);
    return recoveredChild;
  }

  async acquireChildLock(parentContext, childName, lockData) {
    try {
      await this.store.acquireChildLock(parentContext, childName, lockData);
      return;
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw error;
      }
    }

    const existingLock = await this.store.readChildLock(parentContext, childName);
    const canRecover = shouldRecoverFromExistingLock(existingLock, this.processInspector);

    if (!canRecover) {
      throw createRunningError(childName);
    }

    await this.store.releaseChildLock(parentContext, childName);
    await this.store.acquireChildLock(parentContext, childName, lockData);
  }
}
