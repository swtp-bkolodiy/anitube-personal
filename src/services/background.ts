import * as BackgroundFetch from 'expo-background-fetch';
import * as TaskManager from 'expo-task-manager';
import { MIN_BACKGROUND_INTERVAL_MS } from '../anitube/constants';
import { checkAllTitlesForUpdates } from './updater';

export const BACKGROUND_UPDATE_TASK = 'ANITUBE_PERSONAL_UPDATE';

let defined = false;

export function defineBackgroundTask(): void {
  if (defined) return;
  defined = true;

  TaskManager.defineTask(BACKGROUND_UPDATE_TASK, async () => {
    try {
      const result = await checkAllTitlesForUpdates({ notify: true, concurrency: 1 });
      return result.updated.length > 0
        ? BackgroundFetch.BackgroundFetchResult.NewData
        : BackgroundFetch.BackgroundFetchResult.NoData;
    } catch {
      return BackgroundFetch.BackgroundFetchResult.Failed;
    }
  });
}

export async function registerBackgroundUpdates(): Promise<void> {
  defineBackgroundTask();

  const status = await BackgroundFetch.getStatusAsync();
  if (
    status === BackgroundFetch.BackgroundFetchStatus.Restricted ||
    status === BackgroundFetch.BackgroundFetchStatus.Denied
  ) {
    return;
  }

  const tasks = await TaskManager.getRegisteredTasksAsync();
  const already = tasks.some((t) => t.taskName === BACKGROUND_UPDATE_TASK);
  if (already) return;

  await BackgroundFetch.registerTaskAsync(BACKGROUND_UPDATE_TASK, {
    minimumInterval: Math.ceil(MIN_BACKGROUND_INTERVAL_MS / 1000),
    stopOnTerminate: false,
    startOnBoot: true,
  });
}